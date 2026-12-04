import { useEffect } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { getSocketUrl, navigateToLogin, type Message, type OrgCompany, type OrgUser, type Room } from '../../../api';
import { patchUserInList, patchUserInOrgTree, pickStatusPatch } from '../../../utils/orgTree';
import { useMainSocketStore } from '../../../store';
import { playNotificationSound } from '../../../utils/notificationSound';
import { isNotificationPopupEnabled } from '../../../utils/notificationPopup';
import {
  applyPresenceBatch,
  detectClientDevice,
  mergePresence,
  onlineIdsFromPresence,
  presenceFromList,
  removePresence,
  type OnlinePresenceMap,
  type PresenceChange,
} from '../../../utils/presence';

type MessagesPage = { messages: Message[]; nextCursor: string | null; hasMore: boolean };

type UseMainSocketParams = {
  token: string | null;
  queryClient: QueryClient;
  myIdRef: MutableRefObject<string | undefined>;
  recentTopicRoomRef: MutableRefObject<{ id: string; at: number } | null>;
  mutedRoomIdsRef: MutableRefObject<Set<string>>;
  notificationsSnoozedUntilRef: MutableRefObject<number>;
  setOnlineUserIds: Dispatch<SetStateAction<Set<string>>>;
  setOnlinePresence: Dispatch<SetStateAction<OnlinePresenceMap>>;
  setSocketConnected: Dispatch<SetStateAction<boolean>>;
  setSocket: Dispatch<SetStateAction<Socket | null>>;
  socketRef: MutableRefObject<Socket | null>;
  allRooms: Room[];
  socket: Socket | null;
  socketConnected: boolean;
};

export function useMainSocket({
  token,
  queryClient,
  myIdRef,
  recentTopicRoomRef,
  mutedRoomIdsRef,
  notificationsSnoozedUntilRef,
  setOnlineUserIds,
  setOnlinePresence,
  setSocketConnected,
  setSocket,
  socketRef,
  allRooms,
  socket,
  socketConnected,
}: UseMainSocketParams) {
  useEffect(() => {
    if (!token) return;
    if (socketRef.current?.connected) return;
    const url = getSocketUrl();
    const device = detectClientDevice();
    const s = io(url, {
      path: '/socket.io',
      // presenceBatch: 접속 상태를 2초 묶음(presence_batch)으로 받겠다고 서버에 알린다(구버전 앱은 개별 이벤트).
      auth: { token, device, presenceBatch: true },
      // 서버 재시작 뒤 전원이 같은 순간 다시 붙지 않도록 재접속 시점을 넓게 흩뜨린다
      // (첫 재시도 0.3~5.7초 사이 무작위, 이후 최대 30초).
      reconnectionDelay: 3000,
      reconnectionDelayMax: 30000,
      randomizationFactor: 0.9,
    });
    socketRef.current = s;
    s.on('connect_error', (err: { message?: string }) => {
      if (err?.message?.includes('invalid token')) {
        try {
          localStorage.setItem('forcedLogoutMessage', '다른 기기에서 로그인되어 로그아웃되었습니다.');
          localStorage.removeItem('token');
          if (typeof window !== 'undefined') navigateToLogin();
        } catch {
          // ignore
        }
      }
    });
    s.on('connect', () => {
      setSocketConnected(true);
      if (myIdRef.current) {
        const uid = String(myIdRef.current);
        setOnlineUserIds((prev) => new Set([...prev, uid]));
        setOnlinePresence((prev) => mergePresence(prev, uid, null, device));
      }
    });
    s.on('disconnect', () => {
      setSocketConnected(false);
    });
    // 네트워크가 끊겼다 복구된 뒤에는 그 사이 놓친 메시지가 있을 수 있어
    // 대화방 목록·현재 열려 있는 대화방의 메시지를 다시 불러온다. 열려 있지
    // 않은 방 쿼리는 React Query가 그냥 stale 표시만 하고 실제 재요청은
    // 안 하므로(비활성 쿼리), 불필요한 서버 부하 없이 보이는 것만 보정된다.
    const handleReconnect = () => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    };
    s.io.on('reconnect', handleReconnect);
    s.on('message', (msg: Message) => {
      const withReadCount = { ...msg, readCount: msg.readCount ?? 0 };
      queryClient.setQueryData<InfiniteData<MessagesPage>>(['rooms', msg.roomId, 'messages'], (old) => {
        if (!old?.pages?.length) return { pages: [{ messages: [withReadCount], nextCursor: null, hasMore: false }], pageParams: [undefined] };
        const firstPage = old.pages[0];
        if (firstPage?.messages?.some((m) => m.id === msg.id)) return old;
        const updatedFirst = { ...firstPage, messages: [withReadCount, ...(firstPage.messages ?? [])] };
        return { ...old, pages: [updatedFirst, ...old.pages.slice(1, 5)] };
      });
      // 대화방 목록 전체를 다시 불러오지 않고, 메시지가 온 방 1개만 로컬에서 갱신한다
      // (메시지 수신마다 서버에 목록 전체를 재요청하면 서버 부하·화면 지연이 커짐).
      // 목록에 아직 없는 방(막 초대된 경우 등)만 예외적으로 전체 재조회로 보충한다.
      const myId = myIdRef.current;
      if (myId) {
        const rooms = queryClient.getQueryData<Room[]>(['rooms', myId]);
        const idx = rooms?.findIndex((r) => r.id === msg.roomId) ?? -1;
        if (!rooms || idx === -1) {
          queryClient.refetchQueries({ queryKey: ['rooms', myId] });
        } else {
          const room = rooms[idx];
          const isMine = msg.senderId === myId;
          const recent = recentTopicRoomRef.current;
          const becameTopic = !!recent && recent.id === msg.roomId && Date.now() - recent.at < 5000;
          const updatedRoom: Room = {
            ...room,
            lastMessage: { id: msg.id, content: msg.content, createdAt: msg.createdAt, senderName: msg.sender?.name ?? '' },
            updatedAt: msg.createdAt,
            unreadCount: isMine ? room.unreadCount : (room.unreadCount ?? 0) + 1,
            ...(becameTopic ? { isTopic: true, isGroup: true } : {}),
          };
          if (becameTopic) recentTopicRoomRef.current = null;
          const next = rooms.slice();
          next.splice(idx, 1);
          next.unshift(updatedRoom);
          queryClient.setQueryData(['rooms', myId], next);
        }
      }
      if (msg.senderId !== myIdRef.current) {
        if (notificationsSnoozedUntilRef.current > Date.now()) return;
        if (mutedRoomIdsRef.current.has(String(msg.roomId))) return;
        try {
          const activeRoomId = localStorage.getItem('activeChatRoomId');
          const activeFocused = localStorage.getItem('activeChatFocused');
          if (activeFocused != null && activeFocused !== '0' && activeFocused !== '1') {
            localStorage.removeItem('activeChatFocused');
            localStorage.removeItem('activeChatRoomId');
          } else if (activeRoomId === msg.roomId && activeFocused === '1') return;
        } catch {
          // ignore
        }
        const senderName = msg.sender?.name ?? '알 수 없음';
        const rooms = queryClient.getQueryData<Room[]>(['rooms', myIdRef.current]) ?? [];
        const room = rooms.find((r) => r.id === msg.roomId);
        const isTopic = !!room?.isTopic;
        const roomName = room?.name ?? '';
        // 화면 공유·주변 시선 등으로 팝업이 노출될 수 있어, 프로필 사진·대화 내용은 절대
        // 보여주지 않는다 — 누가(발신자) 왔는지만 알리고 내용은 "메시지가 도착하였습니다."로 고정.
        const title = isTopic && roomName ? `[${roomName} 아젠다] ${senderName}` : `[대화방] ${senderName}`;
        const body = '메시지가 도착하였습니다.';
        playNotificationSound();
        const electronAPI = window.electronAPI;
        if (isNotificationPopupEnabled() && electronAPI?.showNotification) {
          electronAPI.showNotification(title, body, msg.roomId);
        } else if (isNotificationPopupEnabled() && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          if (typeof document !== 'undefined' && document.hidden) new Notification(title, { body });
        }
      }
    });
    s.on('room_read', (payload: { roomId: string; userId: string }) => {
      const uid = myIdRef.current;
      if (payload.userId === uid) {
        // 다른 기기에서 내가 읽음 — 목록 전체를 다시 불러올 필요 없이 그 방의
        // 안 읽은 수만 0으로 로컬 반영한다.
        if (uid) {
          queryClient.setQueryData<Room[]>(['rooms', uid], (rooms) =>
            rooms?.map((r) => (r.id === payload.roomId ? { ...r, unreadCount: 0 } : r)) ?? rooms
          );
        }
        return;
      }
      // 상대가 내가 보낸 메시지를 읽음 — 대화창의 읽음 표시(readCount)만 갱신하면 되고
      // 대화방 목록 자체는 바뀔 게 없어 재조회가 필요 없다.
      queryClient.setQueryData<InfiniteData<MessagesPage>>(['rooms', payload.roomId, 'messages'], (old) => {
        if (!old?.pages?.length) return old ?? { pages: [], pageParams: [] };
        return { ...old, pages: old.pages.map((p) => ({ ...p, messages: (p.messages ?? []).map((m) => m.senderId === myIdRef.current ? { ...m, readCount: Math.max(m.readCount ?? 0, 1) } : m) })) };
      });
    });
    s.on('members_added', () => {
      const uid = myIdRef.current;
      if (uid) queryClient.refetchQueries({ queryKey: ['rooms', uid] });
    });
    s.on('online_list', (payload: { userIds?: string[]; presence?: OnlinePresenceMap }) => {
      const map = presenceFromList(payload.userIds, payload.presence);
      setOnlinePresence(map);
      setOnlineUserIds(new Set(Object.keys(map).filter((id) => map[id].desktop || map[id].mobile)));
    });
    s.on('presence_batch', (payload?: { changes?: PresenceChange[] }) => {
      const changes = payload?.changes;
      if (!Array.isArray(changes) || changes.length === 0) return;
      setOnlinePresence((prev) => {
        const next = applyPresenceBatch(prev, changes);
        if (next !== prev) setOnlineUserIds(onlineIdsFromPresence(next));
        return next;
      });
    });
    s.on('user_online', (payload: {
      userId?: string;
      userName?: string | null;
      device?: 'desktop' | 'mobile';
      devices?: { desktop: boolean; mobile: boolean };
    }) => {
      if (payload.userId) {
        const uid = String(payload.userId);
        setOnlinePresence((prev) => mergePresence(prev, uid, payload.devices ?? null, payload.device));
        setOnlineUserIds((prev) => new Set([...prev, uid]));
      }
      // 다른 사용자 로그인 팝업 알림은 업무 방해 민원으로 제거함 (온라인 상태 표시는 그대로 유지).
    });
    s.on('user_presence', (payload: {
      userId?: string;
      device?: 'desktop' | 'mobile';
      devices?: { desktop: boolean; mobile: boolean };
    }) => {
      if (!payload.userId) return;
      const uid = String(payload.userId);
      setOnlinePresence((prev) => mergePresence(prev, uid, payload.devices ?? null, payload.device));
      setOnlineUserIds((prev) => {
        const devices = payload.devices;
        const next = new Set(prev);
        if (devices && !devices.desktop && !devices.mobile) next.delete(uid);
        else next.add(uid);
        return next;
      });
    });
    s.on('user_offline', (payload: { userId?: string }) => {
      if (payload.userId) {
        const uid = String(payload.userId);
        setOnlinePresence((prev) => removePresence(prev, uid));
        setOnlineUserIds((prev) => {
          const next = new Set(prev);
          next.delete(uid);
          return next;
        });
      }
    });
    s.on('memo', (payload: { memoId?: string; subject?: string; senderName?: string }) => {
      queryClient.invalidateQueries({ queryKey: ['memos'] });
      if (notificationsSnoozedUntilRef.current > Date.now()) return;
      const title = payload.senderName ? `쪽지: ${payload.senderName}` : '새 쪽지';
      // 제목(subject)도 내용 유출이 될 수 있어 보여주지 않는다.
      const body = '메시지가 도착하였습니다.';
      playNotificationSound();
      const electronAPI = window.electronAPI;
      if (isNotificationPopupEnabled() && electronAPI?.showNotification) {
        electronAPI.showNotification(title, body);
      } else if (isNotificationPopupEnabled() && typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
        new Notification(title, { body });
      }
    });
    // 새 메일 팝업 — 서버가 메일 서버 받은편지함을 감시해 수신자에게만 보낸다(docs/mail-notify.md).
    // 제목은 서버 설정(MAIL_WATCH_SHOW_SUBJECT)에 따라 비어 있을 수 있다.
    s.on('mail', (payload: { mailId?: string; from?: string; subject?: string }) => {
      if (notificationsSnoozedUntilRef.current > Date.now()) return;
      const title = payload.from ? `새 메일: ${payload.from}` : '새 메일';
      const body = payload.subject || '새 메일이 도착하였습니다.';
      playNotificationSound();
      const electronAPI = window.electronAPI;
      if (isNotificationPopupEnabled() && electronAPI?.showNotification) {
        electronAPI.showNotification(title, body);
      } else if (isNotificationPopupEnabled() && typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
        new Notification(title, { body });
      }
    });
    // 접속 목록(online_list)은 서버가 연결될 때마다 먼저 보내 주므로 따로 요청하지 않는다
    // (재접속이 몰릴 때 전체 목록이 두 번씩 오가던 것을 줄인다).
    // 누군가 상태 메시지·내선 등을 바꿀 때마다 조직도 전체를 다시 받으면, 접속자 수만큼
    // 조직도 요청이 서버로 몰린다(1,000명이면 한 번에 1,000건). 서버가 바뀐 값을 실어 보내므로
    // 갖고 있는 캐시에서 그 사람만 고친다. 부서 이동처럼 구조가 바뀐 경우에만 다시 받는다.
    s.on('user_status_changed', (payload?: Record<string, unknown>) => {
      const userId = payload?.userId != null ? String(payload.userId) : '';
      const patch = pickStatusPatch(payload);
      if (!userId || !patch || payload?.departmentId !== undefined) {
        queryClient.invalidateQueries({ queryKey: ['org'] });
        return;
      }
      queryClient.setQueriesData<OrgCompany[]>({ queryKey: ['org', 'tree'] }, (old) => patchUserInOrgTree(old, userId, patch));
      queryClient.setQueriesData<OrgUser[]>({ queryKey: ['org', 'department-users'] }, (old) => patchUserInList(old, userId, patch));
    });
    s.on('member_left', () => {
      queryClient.refetchQueries({ queryKey: ['rooms'] });
    });
    setSocket(s);
    useMainSocketStore.getState().setMainSocket(s);
    return () => {
      s.removeAllListeners();
      s.io.off('reconnect', handleReconnect); // 'reconnect'는 소켓이 아니라 매니저(s.io)에 붙는 이벤트라 별도로 떼야 함
      s.disconnect();
      socketRef.current = null;
      setSocket(null);
      useMainSocketStore.getState().setMainSocket(null);
      setSocketConnected(false);
    };
  }, [token, queryClient, myIdRef, recentTopicRoomRef, notificationsSnoozedUntilRef, mutedRoomIdsRef, setOnlineUserIds, setOnlinePresence, setSocket, setSocketConnected, socketRef]);

  useEffect(() => {
    if (!socket || !socketConnected || !allRooms.length) return;
    allRooms.forEach((r) => socket.emit('join_room', r.id));
  }, [socket, socketConnected, allRooms]);
}
