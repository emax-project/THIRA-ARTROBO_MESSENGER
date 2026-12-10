import { useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso';
import type { Message, ReactionGroup, Room } from '../../../api';
import EventCard from '../../../components/EventCard';
import UserAvatar from '../../../components/UserAvatar';
import PollCard from '../../../components/PollCard';
import FileMessage from '../../../components/FileMessage';
import LinkPreview, { extractFirstUrl } from '../../../components/LinkPreview';
import { cn } from '../../../utils/cn';
import { formatDateLabel, getDateKey, isSystemMessage, renderMessageContent, HIDE_CONTEXT_ATTACH } from '../utils';

/** 보드뷰 글·댓글의 작성자 아바타: 프로필 사진이 있으면 사진, 없으면 이름 첫 글자(일반 대화창과 같은 방식) */
function SenderAvatar({ message, room, isDark, size, fontSize }: { message: Message; room?: Room; isDark: boolean; size: number; fontSize: number }) {
  return (
    <span className="shrink-0 rounded-full overflow-hidden" style={{ width: size, height: size }} aria-hidden>
      <UserAvatar
        userId={message.senderId}
        name={message.sender?.name ?? '?'}
        avatarUrlPath={message.sender?.avatarUrl ?? room?.members.find((member) => member.id === message.senderId)?.avatarUrl}
        style={{ width: '100%', height: '100%', borderRadius: '50%' }}
        imgStyle={{ objectFit: 'cover' }}
        initialStyle={{ display: 'grid', placeItems: 'center', fontSize, fontWeight: 700, background: isDark ? '#334155' : '#e2e8f0', color: isDark ? '#94a3b8' : '#64748b' }}
      />
    </span>
  );
}

type BoardMessageListProps = {
  rootPosts: Message[];
  listRef: RefObject<VirtuosoHandle>;
  pageCount: number;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  onAtBottomStateChange: (atBottom: boolean) => void;
  repliesMap: Map<string, Message[]>;
  isDark: boolean;
  myId?: string;
  room?: Room;
  setContextMenu: Dispatch<SetStateAction<{ x: number; y: number; message: Message } | null>>;
  showToast: (message: string, type?: 'info' | 'success' | 'error') => void;
  handleReaction: (messageId: string, emoji: string) => void | Promise<void>;
  boardCommentInputs: Record<string, string>;
  setBoardCommentInputs: Dispatch<SetStateAction<Record<string, string>>>;
  /** 서버 확인·재전송을 거치는 전송 함수(ChatWindow의 useMessageSender) */
  onSendMessage: (payload: { roomId: string; content: string; replyToId?: string }) => string;
  roomId?: string;
};

export default function BoardMessageList({
  rootPosts,
  listRef,
  pageCount,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  onAtBottomStateChange,
  repliesMap,
  isDark,
  myId,
  room,
  setContextMenu,
  showToast,
  handleReaction,
  boardCommentInputs,
  setBoardCommentInputs,
  onSendMessage,
  roomId,
}: BoardMessageListProps) {
  const [firstItemIndex, setFirstItemIndex] = useState(1_000_000);
  const previousHead = useRef(rootPosts[0]?.id);
  const previousPageCount = useRef(pageCount);

  useEffect(() => {
    if (pageCount > previousPageCount.current && previousHead.current) {
      const oldHeadIndex = rootPosts.findIndex((post) => post.id === previousHead.current);
      if (oldHeadIndex > 0) setFirstItemIndex((index) => index - oldHeadIndex);
    }
    previousPageCount.current = pageCount;
    previousHead.current = rootPosts[0]?.id;
  }, [pageCount, rootPosts]);

  const renderPost = (m: Message, idx: number) => {
    const elements: React.ReactNode[] = [];
    const prevMsg = idx > 0 ? rootPosts[idx - 1] : null;
    const curDateKey = getDateKey(m.createdAt);
    const prevDateKey = prevMsg ? getDateKey(prevMsg.createdAt) : null;
    if (idx === 0 || curDateKey !== prevDateKey) {
      elements.push(
        <div key={`date-${curDateKey}-${m.id}`} className="flex items-center justify-center py-3">
          <span className="text-xs text-white bg-black/25 py-1 px-3.5 rounded-xl">
            {formatDateLabel(new Date(m.createdAt))}
          </span>
        </div>
      );
    }
    if (isSystemMessage(m.content) && !m.fileUrl && m.eventTitle == null && !m.poll) {
      elements.push(
        <div key={m.id} className="flex items-center justify-center py-1.5">
          <span className="text-xs text-white bg-black/25 py-1 px-3.5 rounded-xl text-center">
            {m.content}
          </span>
        </div>
      );
      return elements;
    }
    if (m.deletedAt) {
      elements.push(
        <div key={m.id} className={cn('w-full max-w-full p-4 rounded-xl flex flex-col gap-3', isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200', 'border shadow-sm')}>
          <div className="flex items-center justify-between gap-2.5 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <SenderAvatar message={m} room={room} isDark={isDark} size={40} fontSize={15} />
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className={cn('text-sm font-semibold', isDark ? 'text-slate-200' : 'text-slate-900')}>
                  {m.sender?.name ?? '알 수 없음'}
                </span>
                <span className={cn('text-xs shrink-0', isDark ? 'text-slate-400' : 'text-slate-500')}>
                  {new Date(m.createdAt).toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          </div>
          <div className={cn('text-sm whitespace-pre-wrap break-words leading-relaxed opacity-60 italic', isDark ? 'text-slate-200' : 'text-slate-700')}>
            [삭제된 메시지]
          </div>
        </div>
      );
      return elements;
    }
    const replies = repliesMap.get(m.id) || [];
    elements.push(
      <div
        key={m.id}
        id={`msg-${m.id}`}
        className={cn(
          'w-full max-w-full p-4 rounded-xl flex flex-col gap-3 border shadow-sm',
          isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200',
        )}
        onContextMenu={(e) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, message: m }); }}
      >
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <SenderAvatar message={m} room={room} isDark={isDark} size={40} fontSize={15} />
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className={cn('text-sm font-semibold', isDark ? 'text-slate-200' : 'text-slate-900')}>
                {m.sender?.name ?? '알 수 없음'}
              </span>
              <span className={cn('text-xs shrink-0', isDark ? 'text-slate-400' : 'text-slate-500')}>
                {new Date(m.createdAt).toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="border-none bg-transparent cursor-pointer p-1.5 rounded-full flex items-center justify-center transition-colors shrink-0"
            onClick={(e) => { e.stopPropagation(); setContextMenu({ x: e.clientX, y: e.clientY, message: m }); }}
            title="더보기"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" className={isDark ? 'text-slate-400' : 'text-slate-500'}>
              <circle cx="8" cy="3" r="1.5" /><circle cx="8" cy="8" r="1.5" /><circle cx="8" cy="13" r="1.5" />
            </svg>
          </button>
        </div>
        {!HIDE_CONTEXT_ATTACH && (m.contextFilePath || m.contextBranch) && (
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              const str = m.contextFilePath
                ? m.contextFilePath + (m.contextLine ? `:${m.contextLine}` : '')
                : (m.contextBranch || '');
              if (str && navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(str).then(() => showToast('복사되었습니다.', 'success'));
              }
            }}
            className={cn('text-[11px] py-1 px-2.5 mb-1.5 rounded-md cursor-pointer inline-block', isDark ? 'bg-blue-500/15 text-blue-200' : 'bg-brand-dark/10 text-brand-dark')}
            title="클릭하여 복사"
          >
            📍 {[m.contextFilePath, m.contextLine ? `:${m.contextLine}` : null, m.contextBranch ? ` (${m.contextBranch})` : null].filter(Boolean).join('')}
          </div>
        )}
        <div className={cn('text-sm whitespace-pre-wrap break-words leading-relaxed pl-0', isDark ? 'text-slate-200' : 'text-slate-700')}>
          {m.poll ? (
            <PollCard poll={m.poll} myId={myId} isMine={m.senderId === myId} />
          ) : m.eventTitle != null ? (
            <EventCard title={m.eventTitle} startAt={m.eventStartAt!} endAt={m.eventEndAt!} description={m.eventDescription ?? undefined} isMine={m.senderId === myId} />
          ) : m.fileUrl ? (
            <FileMessage message={m} />
          ) : (
            <>
              {renderMessageContent(m.content, isDark)}
              {extractFirstUrl(m.content) && <LinkPreview url={extractFirstUrl(m.content)!} isDark={isDark} />}
            </>
          )}
          {m.editedAt && <span className="text-[11px] opacity-60 mt-1 block">(수정됨)</span>}
        </div>
        <div className={cn('flex items-center gap-3 flex-wrap pt-2 border-t', isDark ? 'border-slate-700 text-slate-400' : 'border-slate-200 text-slate-500', 'text-xs')}>
          {m.senderId === myId && room && (() => {
            const memberCount = room.members?.length ?? 0;
            if (memberCount <= 2) return null;
            const totalReaders = memberCount - 1;
            const readCount = m.readCount ?? 0;
            const unreadCount = Math.max(0, totalReaders - readCount);
            if (unreadCount === 0) return null;
            return (
              <span className={cn('text-xs font-bold', isDark ? 'text-brand' : 'text-brand')}>{unreadCount}</span>
            );
          })()}
          {m.reactions && m.reactions.length > 0 ? (
            <span className="flex items-center gap-1.5">
              {m.reactions.map((r: ReactionGroup) => (
                <button
                  key={r.emoji}
                  type="button"
                  onClick={() => handleReaction(m.id, r.emoji)}
                  className={cn(
                    'border rounded-xl py-0.5 px-2 text-[13px] cursor-pointer flex items-center gap-1',
                    myId && r.userIds.includes(myId)
                      ? (isDark ? 'border-blue-400 bg-blue-400/15' : 'border-brand-dark bg-brand-dark/10')
                      : (isDark ? 'border-slate-600 bg-transparent' : 'border-slate-200 bg-transparent'),
                  )}
                >
                  {r.emoji} {r.count}
                </button>
              ))}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => handleReaction(m.id, '👍')}
              className={cn(
                'py-1 px-2.5 border rounded-lg text-xs cursor-pointer shrink-0',
                isDark ? 'border-slate-600 bg-slate-700 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-500',
              )}
            >
              👍 좋아요
            </button>
          )}
        </div>
        {replies.length > 0 && (
          <div className={cn('border-t pt-3 flex flex-col gap-2.5', isDark ? 'border-slate-700' : 'border-slate-200')}>
            {replies.map((reply) => (
              <div
                key={reply.id}
                id={`msg-${reply.id}`}
                className={cn('flex items-start gap-2 py-1 border-b pb-2.5', isDark ? 'border-slate-700/40' : 'border-slate-200/60')}
                onContextMenu={(e) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, message: reply }); }}
              >
                <SenderAvatar message={reply} room={room} isDark={isDark} size={28} fontSize={11} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={cn('text-[13px] font-semibold', isDark ? 'text-slate-200' : 'text-slate-800')}>
                      {reply.sender?.name ?? '알 수 없음'}
                    </span>
                    <span className={cn('text-[11px]', isDark ? 'text-slate-500' : 'text-slate-400')}>
                      {new Date(reply.createdAt).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  {reply.deletedAt ? (
                    <div className={cn('text-[13px] italic mt-0.5', isDark ? 'text-slate-500' : 'text-slate-400')}>
                      [삭제된 댓글]
                    </div>
                  ) : reply.fileUrl ? (
                    <div className="mt-1"><FileMessage message={reply} /></div>
                  ) : (
                    <div className={cn('text-[13px] leading-relaxed mt-0.5 whitespace-pre-wrap break-words', isDark ? 'text-slate-300' : 'text-slate-700')}>
                      {renderMessageContent(reply.content, isDark)}
                    </div>
                  )}
                  {reply.reactions && reply.reactions.length > 0 && (
                    <div className="flex gap-1 mt-1">
                      {reply.reactions.map((r: ReactionGroup) => (
                        <button
                          key={r.emoji}
                          type="button"
                          onClick={() => handleReaction(reply.id, r.emoji)}
                          className={cn(
                            'border rounded-lg py-0.5 px-1.5 text-[11px] cursor-pointer flex items-center gap-1',
                            myId && r.userIds.includes(myId)
                              ? (isDark ? 'border-blue-400 bg-blue-400/15' : 'border-brand-dark bg-brand-dark/10')
                              : (isDark ? 'border-slate-600 bg-transparent' : 'border-slate-200 bg-transparent'),
                          )}
                        >
                          {r.emoji} {r.count}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        <div className={cn('flex items-center gap-2 border-t pt-2.5', isDark ? 'border-slate-700' : 'border-slate-200')}>
          <input
            type="text"
            value={boardCommentInputs[m.id] || ''}
            onChange={(e) => setBoardCommentInputs((prev) => ({ ...prev, [m.id]: e.target.value }))}
            placeholder="댓글을 입력하세요..."
            className={cn(
              'flex-1 py-2 px-3 border rounded-full text-[13px] outline-none',
              isDark ? 'border-slate-600 bg-slate-950 text-slate-200' : 'border-slate-200 bg-slate-50 text-slate-800',
            )}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                if ((e.nativeEvent as KeyboardEvent).isComposing) return;
                e.preventDefault();
                const text = (boardCommentInputs[m.id] || '').trim();
                if (text && roomId) {
                  onSendMessage({ roomId, content: text, replyToId: m.id });
                  setBoardCommentInputs((prev) => ({ ...prev, [m.id]: '' }));
                }
              }
            }}
          />
          <button
            type="button"
            className={cn('py-1.5 px-3.5 border-none rounded-2xl text-white text-xs font-semibold cursor-pointer shrink-0', 'bg-brand-dark')}
            onClick={() => {
              const text = (boardCommentInputs[m.id] || '').trim();
              if (text && roomId) {
                onSendMessage({ roomId, content: text, replyToId: m.id });
                setBoardCommentInputs((prev) => ({ ...prev, [m.id]: '' }));
              }
            }}
          >
            전송
          </button>
        </div>
      </div>
    );
    return elements;
  };

  return (
    <Virtuoso
      ref={listRef}
      style={{ height: '100%' }}
      className="overflow-x-hidden"
      data={rootPosts}
      computeItemKey={(_, post) => post.id}
      firstItemIndex={firstItemIndex}
      initialTopMostItemIndex={{ index: 'LAST', align: 'end' }}
      itemContent={(index, post) => <div className="px-5 pb-2.5">{renderPost(post, index - firstItemIndex)}</div>}
      followOutput={(atBottom) => atBottom || rootPosts[rootPosts.length - 1]?.senderId === myId ? 'auto' : false}
      atBottomStateChange={onAtBottomStateChange}
      startReached={() => {
        if (hasNextPage && !isFetchingNextPage) onLoadMore();
      }}
      components={{
        Header: () => isFetchingNextPage ? (
          <div className="py-2 text-center text-[13px] text-slate-500">이전 메시지 불러오는 중...</div>
        ) : null,
      }}
    />
  );
}
