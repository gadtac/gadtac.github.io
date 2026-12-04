import React, { useEffect, useRef, useState, createContext, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import styled from 'styled-components';

import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  onSnapshot,
  addDoc,
  serverTimestamp,
  updateDoc,
  setDoc,
  deleteDoc,
  limitToLast,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { parseAttachments, type Attachment } from '../game/attachments';
import { AttachmentList } from './attachments';
import { ratingColor } from '../game/rating';
import { RatedNickname } from './rated-nickname';
import 'katex/dist/katex.min.css';
import { limit, startAfter } from 'firebase/firestore';
import SideMenu from './sidemenu';
import { getUserDocument } from '../user-document';
import { loadNickname, nicknameFromUserData } from '../game/user-label';
import { NAMELESS_SCHOLAR } from '../game/nameless-scholar';
import { ChatMessageBody } from './chat-message-body';
import { usePageTitle } from '../page-title';
import { useLanguage } from '../language';
import { saveUtterance } from '../game/saved-utterances';
import AttachProblemWidget from './attach-problem-widget';
import { appendProblemLink } from '../game/attachable-problems';
import { markDocumentsRead, parseReadBy, readerCount } from '../game/read-receipts';
import { MessageReadCount, ReadReceiptPrompt, useReadReceiptPreference } from './read-receipt-prompt';

interface Person {
  id: string;
  name: string; // This will store the nickname
}
interface MessageProps {
  isNewest?: boolean;
}
type ChatMessage = {
  id: string;
  authorId: string;
  nickname: string;
  content: string;
  timestamp: any;
  reactions: Record<string, string[]>;
  attachments: Attachment[];
  readBy: string[];
};

// Normalize message shape from Firestore docs (handles legacy field names)
const normalizeMessageFromDoc = (docSnapshot: any): ChatMessage => {
  const data = docSnapshot.data ? docSnapshot.data() : docSnapshot;
  const authorId = data?.authorId || data?.author || data?.uid || data?.userId || '';
  const nickname = data?.nickname || data?.displayName || '';
  const content = data?.content || data?.text || '';
  const timestamp = data?.timestamp || data?.createdAt || null;
  const reactions = data?.reactions || {};

  return {
    id: docSnapshot.id || (data && data.id) || `unknown-${Math.random().toString(36).slice(2,9)}`,
    authorId,
    nickname,
    content,
    timestamp,
    reactions,
    attachments: parseAttachments(data?.attachments),
    readBy: parseReadBy(data?.readBy),
  } as ChatMessage;
};


const MessageContent = styled.div`
  font-size: 14px;
  color: #fff;
  margin-top: 5px;

  /* Add styles for Markdown elements */
  p {
    margin: 0 0 10px;
  }

  h1, h2, h3, h4, h5, h6 {
    margin: 10px 0;
    font-weight: bold;
  }

  ul, ol {
    margin: 10px 0;
    padding-left: 20px;
  }

  li {
    margin-bottom: 5px;
  }

  code {
    background-color: #333;
    color: #FFD700;
    padding: 2px 4px;
    border-radius: 4px;
    font-family: monospace;
  }

  pre {
    background-color: #333;
    color: #FFD700;
    padding: 10px;
    border-radius: 5px;
    overflow-x: auto;
  }

  blockquote {
    margin: 10px 0;
    padding-left: 15px;
    border-left: 4px solid #1d9bf0;
    color: #aaa;
    font-style: italic;
  }

  em, i {
    font-style: italic;
  }

  strong, b {
    font-weight: bold;
  }
`;
interface ReactionModalContextType {
  state: ReactionModalState;
  setReactionModal: (state: ReactionModalState) => void;
}
interface ReactionModalState {
  isOpen: boolean;
  emoji: string;
  userIds: string[];
}
const BlueButton = styled.button`
  padding: 10px 16px;
  background-color: rgb(4, 189, 41);
  color: white;
  border: none;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  margin-top: 12px;
  
  &:hover {
    background-color: rgb(0, 100, 60);
  }
`;


const MessageMeta = styled.div`
  font-size: 12px;
  color: #aaa;
  margin-bottom: 5px;
  display: flex;
  justify-content: space-between;
  align-items: center; /* This centers vertically */
  position: relative; /* Needed for absolute positioning of child elements */
  padding-right: 20px; /* Make space for the button */
`;

const PageShell = styled.div`
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 16px;
  width: min(1400px, calc(100% - 32px));
  height: calc(100vh - 88px);
  margin: 0 auto;
  padding: 80px 0 16px;
  box-sizing: border-box;

  @media (max-width: 860px) {
    grid-template-columns: 1fr;
    height: auto;
    min-height: calc(100vh - 88px);
    padding-right: 56px;
  }
`;

const Sidebar = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 0;
  background-color: #001f3f;
  color: white;
  padding: 20px;
  overflow-y: auto;
  border-radius: 16px;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.3);
`;

const SidebarTitle = styled.h3`
  margin-bottom: 20px;
  font-size: 18px;
  text-align: center;
`;

const MemberItem = styled.div`
  padding: 10px;
  margin-bottom: 10px;
  background-color: #003366;
  border-radius: 5px;
  cursor: pointer;
  transition: background-color 0.2s ease-in-out;

  &:hover {
    background-color: #002244;
  }
`;

const NoMembersMessage = styled.p`
  text-align: center;
  color: #aaa;
`;
interface ReactionWithTooltipProps {
  emoji: string;
  userIds: string[];
  messageId: string;
  onReactionClick: (emoji: string) => void;
}

const ErrorMessage = styled.div`
  text-align: center;
  color: tomato;
  font-size: 16px;
  margin-top: 20px;
`;

const LoadingMessage = styled.div`
  text-align: center;
  color: #aaa;
  font-size: 16px;
  margin-top: 20px;
`;

const ChatWrapper = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  height: 100%;
  background-color: #2c2f33;
  border-radius: 16px;
  overflow: visible;
`;

const ChatBox = styled.div`
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  padding: 16px;
  background: #2c2f33;
  color: #ffffff;
  scroll-behavior: smooth;
  position: relative;
`;
const MessageRow = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 8px;
  margin-bottom: 8px;
  width: 100%;
`;

const Message = styled.div<MessageProps>`
  flex: 1;
  min-width: 0;
  background: #444;
  color: #fff;
  padding: 10px;
  border-radius: 8px;
  white-space: pre-wrap;
  position: relative;
  border-left: 3px solid ${props => props.isNewest ? '#7289da' : 'transparent'};
`;
const InputWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  padding: 12px;
  width: 100%;
  box-sizing: border-box;
  background-color: #23272a;
  border-top: 1px solid #3a3f44;
  position: relative;
  z-index: 20;
  overflow: visible;
  border-radius: 0 0 16px 16px;
`;


const MessageInput = styled.textarea<{ rows: number }>`
  resize: none;
  flex: 1;
  min-width: 0;
  width: auto;
  max-width: 100%;
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 14px;
  font-family: inherit;
  border: 1px solid #555;
  background: #1e2124;
  color: white;
  line-height: 1.4;
  box-sizing: border-box;
  max-height: 140px;
`;

const SendButton = styled.button`
  padding: 10px 16px;
  background: #7289da;
  color: white;
  border: none;
  border-radius: 999px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 700;
  flex-shrink: 0;

  &:hover {
    background: #5b6eae;
  }

  &:disabled {
    background: #555;
    cursor: not-allowed;
  }
`;

const ReactionTooltip = styled.div`
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%);
  background: #333;
  color: white;
  padding: 5px 10px;
  border-radius: 5px;
  font-size: 12px;
  white-space: nowrap;
  z-index: 99999;  // High enough to make sure it floats above chat content
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.2);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s;
`;

const ReactionWithTooltipContainer = styled.div`
  position: relative;
  display: inline-block;

  &:hover ${ReactionTooltip} {
    opacity: 1; // Make tooltip visible on hover
    z-index: 100000;  // Ensure tooltip appears above all other content
  }
`;

const ModalOverlay = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0,0,0,0.7);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 2000;
`;

const ModalContent = styled.div`
  background: #333;
  padding: 20px;
  border-radius: 10px;
  max-width: 80%;
  max-height: 80vh;
  overflow-y: auto;
`;

const ModalTitle = styled.h3`
  margin-top: 0;
  color: white;
`;

const ModalCloseButton = styled.button`
  position: absolute;
  top: 10px;
  right: 10px;
  background: none;
  border: none;
  color: white;
  font-size: 20px;
  cursor: pointer;
`;

const MoreOptionsButton = styled.button`
  background: none;
  border: none;
  color: #aaa;
  cursor: pointer;
  padding: 0 5px;
  font-size: 16px;
  position: absolute; /* Absolute positioning */
  right: 5px; /* Stick to right */
  top: 30px; /* Place at top */
  transform: none;
  &:hover {
    color: #fff;
  }
`;

const OptionsMenu = styled.div`
  position: absolute;
  left: 0;
  top: 20%;
  background: #333;
  border-radius: 5px;
  z-index: 100;
  min-width: 120px;
  border: 1px solid #555;
`;

const OptionItem = styled.div`
padding: 8px 12px;
color: #fff;
cursor: pointer;
&:hover {
  background: #444;
}
`;

const ReactionsContainer = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-left: auto;  // Ensures reactions are aligned to the right
`;

const Reaction = styled.div`
  background: rgba(0, 0, 0, 0.3);
  padding: 2px 6px;
  border-radius: 10px;
  font-size: 12px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 3px;
  position: relative;
  &:hover {
    background: rgba(0, 0, 0, 0.5);
  }
`;


const ReactionPicker = styled.div`
position: absolute;
bottom: 100%;
right: 0;
background: #333;
border-radius: 10px;
padding: 5px;
display: grid;
grid-template-columns: repeat(4, 1fr);
gap: 5px;
z-index: 100;
box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
`;

const EmojiButton = styled.button`
background: none;
border: none;
font-size: 16px;
cursor: pointer;
padding: 5px;
&:hover {
  background: #444;
  border-radius: 5px;
}
`;

const ChangeNameButton = styled.button`
  margin-left: 10px;
  padding: 5px 10px;
  background: #ffcc00;
  border: none;
  border-radius: 5px;
  cursor: pointer;
  font-size: 12px;

  &:hover {
    background: #e6b800;
  }
`;
const EditIcon = () => (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="black"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  );
  
  interface ReactionData {
    [emoji: string]: string[]; // emoji -> array of user IDs who reacted
  }
  
  const ReactionModalContext = createContext<ReactionModalContextType | undefined>(undefined);

  export const ReactionModalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [state, setState] = useState<ReactionModalState>({
      isOpen: false,
      emoji: '',
      userIds: [],
    });
  
    return (
      <ReactionModalContext.Provider value={{ state, setReactionModal: setState }}>
        {children}
      </ReactionModalContext.Provider>
    );
  };
const Monoids : React.FC = () => {
  const { t } = useLanguage();
  const { monoidId } = useParams<{ monoidId: string }>();
  
  const [monoidName, setMonoidName] = useState<string>('');
  usePageTitle(monoidName);
  const [reactionModal, setReactionModal] = useState<{
    isOpen: boolean;
    emoji: string;
    userIds: string[];
  }>({
    isOpen: false,
    emoji: '',
    userIds: [],
  });
  const [lastMessageId, setLastMessageId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState({ x: 0, y: 0 });
  const [members, setMembers] = useState<Person[]>([]);
  const [isMember, setIsMember] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [rows, setRows] = useState(1);
  const [isInviting, setIsInviting] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [lastVisible, setLastVisible] = useState<any>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [userColors, setUserColors] = useState<{ [id: string]: string }>({});
  const [isDM, setIsDM] = useState(false);
  
  const MESSAGE_BATCH_SIZE = 50;
  const user = auth.currentUser;
  const navigate = useNavigate();
  const [userNicknames, setUserNicknames] = useState<Record<string, string>>({});
  const chatRef = useRef<HTMLDivElement>(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [newMonoidName, setNewMonoidName] = useState('');
const [coinCount, setCoinCount] = useState<number | null>(null);
const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
const [editInput, setEditInput] = useState('');
const [showOptionsForMessage, setShowOptionsForMessage] = useState<string | null>(null);
const [showReactionPickerForMessage, setShowReactionPickerForMessage] = useState<string | null>(null);
const emojis = ['👍', '❤️', '😂', '😮', '😢', '🔥', '👎', '🎉', '🤔', '👀', '🤯', '💩'];
  const markedRead = useRef(new Set<string>());
  const { promptOpen, enabled: showReadCounts, choose: chooseReadReceipts } = useReadReceiptPreference();

  useEffect(() => {
    if (!monoidId) return;
    const unsubscribe = onSnapshot(
      query(
        collection(db, 'monoids', monoidId, 'messages'),
        orderBy('timestamp', 'asc'),
        limitToLast(80)
      ),
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type !== 'modified') return;
          const next = normalizeMessageFromDoc(change.doc);
          setMessages((prev) =>
            prev.map((msg) => (msg.id === next.id ? { ...msg, readBy: next.readBy } : msg))
          );
        });
      }
    );
    return () => unsubscribe();
  }, [monoidId]);

  useEffect(() => {
    if (!showReadCounts || !user?.uid || !monoidId) return;
    const pending = messages.filter(
      (msg) =>
        msg.authorId !== user.uid &&
        !(msg.readBy ?? []).includes(user.uid) &&
        !markedRead.current.has(msg.id)
    );
    if (pending.length === 0) return;
    pending.forEach((msg) => markedRead.current.add(msg.id));
    setMessages((prev) =>
      prev.map((msg) =>
        pending.some((item) => item.id === msg.id)
          ? { ...msg, readBy: [...(msg.readBy ?? []), user.uid] }
          : msg
      )
    );
    void markDocumentsRead(
      pending.map((msg) => doc(db, 'monoids', monoidId, 'messages', msg.id)),
      user.uid
    );
  }, [messages, monoidId, showReadCounts, user?.uid]);
// 1. Load initial messages (oldest at top, newest at bottom)
useEffect(() => {
  if (!monoidId) return;

  const loadInitialMessages = async () => {
    setLoadingMore(true);
    try {
      const messagesRef = collection(db, 'monoids', monoidId, 'messages');
      const q = query(
        messagesRef,
        orderBy('timestamp', 'asc'), // Oldest first
        limit(100)
      );
      
      const querySnapshot = await getDocs(q);
      const newMessages = querySnapshot.docs.map((d) => normalizeMessageFromDoc(d));
      
      setMessages(newMessages);
      setLastVisible(querySnapshot.docs[querySnapshot.docs.length - 1]);
      
      // Scroll to bottom after initial load
      setTimeout(() => {
        if (chatRef.current) {
          chatRef.current.scrollTop = chatRef.current.scrollHeight;
        }
      }, 100);
    } catch (error) {
      console.error("Error loading messages:", error);
    } finally {
      setLoadingMore(false);
    }
  };

  loadInitialMessages();

  // 2. Real-time listener for NEW messages (append at bottom)
  const messagesRef = collection(db, 'monoids', monoidId, 'messages');
  const unsubscribe = onSnapshot(
    query(messagesRef, orderBy('timestamp', 'asc'), limitToLast(1)), // ✅ get the newest (last) message
    (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === "added" && !messages.some(m => m.id === change.doc.id)) {
          const newMessage = normalizeMessageFromDoc(change.doc);

          setMessages(prev => [...prev, newMessage]); // ✅ append at bottom
        }
      });
    }
  );
  

  return () => unsubscribe();
}, [monoidId]);
const getReactionNames = async (userIds: string[]): Promise<string[]> => {
  // First try to get names from cache
  const cachedNames = userIds.map(userId => 
    userNicknames[userId] || NAMELESS_SCHOLAR
  );
  
  // If we have all names cached, return them
  if (cachedNames.every(name => !name.startsWith('User'))) {
    return cachedNames;
  }

  // Otherwise fetch missing names
  try {
    const updatedNicknames = {...userNicknames};
    await Promise.all(
      userIds.filter((id) => !userNicknames[id]).map(async (id) => {
        updatedNicknames[id] = await loadNickname(id);
      })
    );
    setUserNicknames(updatedNicknames);
    
    return userIds.map(userId => 
      updatedNicknames[userId] || NAMELESS_SCHOLAR
    );
  } catch (error) {
    console.error('Error fetching user names:', error);
    return cachedNames;
  }
};
// 3. Load older messages (prepend at top)
const loadMoreMessages = async () => {
  if (!monoidId || !lastVisible || loadingMore) return;

  setLoadingMore(true);
  try {
    const messagesRef = collection(db, 'monoids', monoidId, 'messages');
    const next = query(
      messagesRef,
      orderBy('timestamp', 'asc'),
      startAfter(lastVisible),
      limit(50)
    );

    const snapshot = await getDocs(next);
    if (snapshot.empty) {
      setHasMore(false);
      return;
    }

    const newMessages = snapshot.docs.map((entry) => normalizeMessageFromDoc(entry));

    // Save scroll position before update
    const prevScrollHeight = chatRef.current?.scrollHeight || 0;
    const prevScrollTop = chatRef.current?.scrollTop || 0;

    // Add older messages to START of array
    setMessages(prev => [...newMessages, ...prev]); 


    setLastVisible(snapshot.docs[snapshot.docs.length - 1]);

    // Maintain scroll position
    setTimeout(() => {
      if (chatRef.current) {
        chatRef.current.scrollTop = chatRef.current.scrollHeight - prevScrollHeight + prevScrollTop;
      }
    }, 0);
  } catch (error) {
    console.error("Error loading more messages:", error);
  } finally {
    setLoadingMore(false);
  }
};

// 4. Update your message rendering

  useEffect(() => {
      const fetchCoinCount = async () => {
        if (!user) return;
    
        try {
          const usersQuery = query(collection(db, "users"), where("id", "==", auth.currentUser?.uid));
          const userSnapshot = await getDocs(usersQuery);
    
          if (!userSnapshot.empty) {
            const userDoc = userSnapshot.docs[0]; // Get the first matching document
            
           
    
            if (userDoc.exists()) {
              const userData = userDoc.data();
              setCoinCount(userData.coins ?? 0); // Use nullish coalescing to default to 0 if coins is undefined or null
            } else {
              setCoinCount(0); // Default to 0 if the user document doesn't exist
            }
          }
        } catch (error) {
          console.error("Error fetching coin count:", error);
          setCoinCount(0); // Default to 0 in case of an error
        }
      };
    
      fetchCoinCount();
    }, [user]);
    const optionsMenuRef = useRef<HTMLDivElement | null>(null);

useEffect(() => {
  const handleClickOutside = (event: MouseEvent) => {
    if (
      optionsMenuRef.current &&
      !optionsMenuRef.current.contains(event.target as Node)
    ) {
      setShowOptionsForMessage(null);
    }
  };

  document.addEventListener("mousedown", handleClickOutside);
  return () => {
    document.removeEventListener("mousedown", handleClickOutside);
  };
}, [showOptionsForMessage]);
useEffect(() => {
    const fetchAllNicknames = async () => {
      const uniqueAuthorIds = [...new Set(messages.map(msg => msg.authorId))];
      const nicknameMap: Record<string, string> = {};

      await Promise.all(uniqueAuthorIds.map(async (authorId) => {
        nicknameMap[authorId] = await loadNickname(authorId);
      }));

      setUserNicknames(nicknameMap);
    };

    if (messages.length > 0) {
      fetchAllNicknames();
    }
  }, [messages]);
  
  

  const ReactionWithTooltip: React.FC<ReactionWithTooltipProps> = ({ 
    emoji, 
    userIds, 
    messageId, 
    onReactionClick 
  }) => {
    const [tooltipContent, setTooltipContent] = useState<string>('Loading...');
    const [isLoading, setIsLoading] = useState<boolean>(false);
  
    const handleMouseEnter = async () => {
      if (tooltipContent === 'Loading...') {
        setIsLoading(true);
        try {
          const names = await getReactionNames(userIds.slice(0, 5)); // Only load first 5 names
          const content = userIds.length > 5 
            ? `${names.join(', ')} and ${userIds.length - 5} more reacted with ${emoji}`
            : `${names.join(', ')} reacted with ${emoji}`;
          setTooltipContent(content);
        } catch (error) {
          setTooltipContent('Error loading names');
        } finally {
          setIsLoading(false);
        }
      }
    };
  
    const handleClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (userIds.length > 5) {
        setReactionModal({
          isOpen: true,
          emoji,
          userIds,
        });
      } else {
        onReactionClick(emoji);
      }
    };
  
    return (
      <ReactionWithTooltipContainer>
        <Reaction 
          onClick={handleClick}
          onMouseEnter={handleMouseEnter}
        >
          {emoji} {userIds.length}
          <ReactionTooltip>
            {isLoading ? 'Loading...' : tooltipContent}
          </ReactionTooltip>
        </Reaction>
      </ReactionWithTooltipContainer>
    );
  };

useEffect(() => {
  if (!monoidId || !user) return;

  const fetchMonoidMembers = async () => {
    try {
      const monoidRef = doc(db, 'monoids', monoidId);
      const monoidSnapshot = await getDoc(monoidRef);

      if (!monoidSnapshot.exists()) {
        setIsMember(false);
        return;
      }

      const monoidData = monoidSnapshot.data();

      setMonoidName(monoidData.name || 'Unknown Monoid');
      setIsDM(monoidData.dm === true);

      // 실제 Firestore 구조:
      // monoids/{monoidId}.members = [uid1, uid2, ...]
      const memberIds: string[] = Array.isArray(monoidData.members)
        ? monoidData.members
        : [];

      console.log('Current user UID:', user.uid);
      console.log('Monoid member IDs:', memberIds);

      // 현재 사용자가 멤버인지 먼저 확인
      const currentUserIsMember = memberIds.includes(user.uid);

      console.log('Is current user member?', currentUserIsMember);

      setIsMember(currentUserIsMember);

      // 멤버들의 nickname 가져오기
      const memberList: Person[] = [];
      const colors: { [id: string]: string } = {};

      for (const memberId of memberIds) {
        try {
          const userSnapshot = await getUserDocument(memberId);
          memberList.push({
            id: memberId,
            name: nicknameFromUserData(userSnapshot?.data()),
          });
          colors[memberId] = 'white';
        } catch (error) {
          console.error(
            `Error loading member ${memberId}:`,
            error
          );

          memberList.push({
            id: memberId,
            name: NAMELESS_SCHOLAR,
          });

          colors[memberId] = 'white';
        }
      }

      setMembers(memberList);
      setUserColors(colors);

    } catch (err) {
      console.error('Error loading monoid members:', err);
      setIsMember(false);
    }
  };

  fetchMonoidMembers();
}, [monoidId, user]);
    // Load initial messages
    useEffect(() => {
      if (!monoidId) return;
  
      const q = query(
        collection(db, 'monoids', monoidId, 'messages'),
        orderBy('timestamp', 'asc'),
        limit(MESSAGE_BATCH_SIZE)
      );
  
      const unsubscribe = onSnapshot(q, async (snapshot) => {
        if (!snapshot.empty) {
          const msgs: ChatMessage[] = snapshot.docs.map((d) => normalizeMessageFromDoc(d));
          setMessages(msgs);
        }
      });
      
      return () => unsubscribe();
    }, [monoidId, isInitialLoad]);
  
    // Load more messages when scrolling up
  
 

    useEffect(() => {
      // Only run once when component mounts and messages are loaded
      if (chatRef.current && messages.length > 0) {
        const scrollToBottom = () => {
          if (chatRef.current) {
            chatRef.current.scrollTop = chatRef.current.scrollHeight;
          }
        };
        // Small timeout to ensure DOM is fully rendered
        const timer = setTimeout(scrollToBottom, 100);
        return () => clearTimeout(timer);
      }
    }, []);
// Also modify your message sending to reset the lastMessageId


// 초기 로드 시 스크롤을 아래로 내리는 효과
useEffect(() => {

    // 짧은 지연 후 실행 (DOM이 완전히 렌더링되도록)
    const timer = setTimeout(() => {
      if (chatRef.current) {
        chatRef.current.scrollTop = chatRef.current.scrollHeight;
      }
    }, 1000);
    
    return () => clearTimeout(timer);
  
}, []); // 컴포넌트 마운트 시 한 번만 실행
useEffect(() => {
  if (chatRef.current) {
    // 컴포넌트가 처음 마운트될 때 스크롤을 맨 아래로 내림
    const initialScroll = () => {
      if (chatRef.current) {
        chatRef.current.scrollTop = chatRef.current.scrollHeight;
      }
    };

    // 100ms 후 실행 (DOM이 완전히 렌더링되도록)
    const timer = setTimeout(initialScroll, 1000);
    return () => clearTimeout(timer);
  }
}, []); // 빈 배열 → 컴포넌트 마운트 시 한 번만 실행

  useEffect(() => {
    if (!monoidId) return;
  
    const q = query(collection(db, 'monoids', monoidId, 'messages'), orderBy('timestamp', 'asc'));
    const unsubscribe = onSnapshot(q, async (snapshot) => {
      if (!snapshot.empty) {
        const msgs: ChatMessage[] = snapshot.docs.map((docSnapshot) =>
          normalizeMessageFromDoc(docSnapshot)
        );
        setMessages(msgs);
       
      }
    });
    
  
    return () => unsubscribe();
  }, [monoidId]);
  

  const handleDeleteMessage = async (messageId: string) => {
    if (!monoidId || !messageId) return;
    
    try {
      const messageRef = doc(db, 'monoids', monoidId, 'messages', messageId);
      await deleteDoc(messageRef);
      setShowOptionsForMessage(null);
    } catch (error) {
      console.error('Error deleting message:', error);
    }
  };
  // Add this function to fetch user data
const fetchUserNickname = async (userId: string): Promise<string> => {
  return loadNickname(userId);
};
  const handleEditMessage = (message: ChatMessage) => {
    setEditingMessageId(message.id);
    setEditInput(message.content);
    setShowOptionsForMessage(null);
  };

  const handleSaveUtterance = async (message: ChatMessage) => {
    if (!user || !monoidId) return;
    try {
      await saveUtterance(user.uid, {
        source: "monoid",
        sourceId: `${monoidId}/${message.id}`,
        sourceTitle: monoidName || "Bonfire",
        author: userNicknames[message.authorId] || message.nickname || "user",
        content: message.content,
      });
      setShowOptionsForMessage(null);
      alert(t("chat.utteranceSaved"));
    } catch (saveError) {
      console.error("Could not save Monoid message:", saveError);
      alert(t("chat.saveUtteranceError"));
    }
  };
  
  const handleUpdateMessage = async () => {
    if (!monoidId || !editingMessageId || !user) return;
    
    try {
      const messageRef = doc(db, 'monoids', monoidId, 'messages', editingMessageId);
      
      if (editInput.trim() === '') {
        await deleteDoc(messageRef);
      } else {
        await updateDoc(messageRef, {
          content: editInput.trim(),
          edited: true,
        });
      }
      
      setEditingMessageId(null);
      setEditInput('');
    } catch (error) {
      console.error('Error updating message:', error);
    }
  };
  
  const handleReaction = async (messageId: string, emoji: string) => {
    if (!monoidId || !messageId || !user) return;
    
    try {
      const messageRef = doc(db, 'monoids', monoidId, 'messages', messageId);
      const messageDoc = await getDoc(messageRef);
      
      if (!messageDoc.exists()) return;
      
      const messageData = messageDoc.data() as ChatMessage;
      const currentReactions = messageData.reactions || {}; // Fallback to empty object
      
      // Get array of user IDs for this emoji or empty array if doesn't exist
      const userReactions = currentReactions[emoji] || []; 
      
      let updatedReactions: ReactionData;
      
      if (userReactions.includes(user.uid)) {
        // Remove reaction
        updatedReactions = {
          ...currentReactions,
          [emoji]: userReactions.filter(id => id !== user.uid)
        };
        // Clean up empty reaction arrays
        if (updatedReactions[emoji].length === 0) {
          delete updatedReactions[emoji];
        }
      } else {
        // Add reaction
        updatedReactions = {
          ...currentReactions,
          [emoji]: [...userReactions, user.uid]
        };
      }
      
      await updateDoc(messageRef, {
        reactions: updatedReactions
      });
      
      setShowReactionPickerForMessage(null);
    } catch (error) {
      console.error('Error updating reaction:', error);
    }
  };
  const handleMemberClick = (memberId: string) => {
    navigate(`/profile/${memberId}`);
  };

  // 4. Optimized send message handler
  const handleSend = async () => {
    if (!input.trim() || !monoidId || !user?.uid) return;
  
    try {
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      const nickname = userDoc.exists() 
        ? userDoc.data().nickname || 'Unknown' 
        : 'Unknown';
  
      // Add message to Firestore - real-time listener will update UI
      await addDoc(collection(db, 'monoids', monoidId, 'messages'), {
        authorId: user.uid,
        nickname,
        content: input.trim(),
        timestamp: serverTimestamp(),
        attachments: [],
        readBy: [user.uid],
      });
  
      setInput('');
      setRows(1);
  
      // Optional: Optimistic update if needed
      const tempId = `temp-${Date.now()}`;
      setMessages(prev => [...prev, {
        id: tempId,
        authorId: user.uid,
        nickname,
        content: input.trim(),
        timestamp: { toDate: () => new Date() },
        attachments: [],
        reactions: {},
        readBy: [user.uid],
      } as ChatMessage]);
  
      // Scroll to bottom only if user is near the bottom
      setTimeout(() => {
        if (chatRef.current) {
          const isNearBottom = chatRef.current.scrollHeight - chatRef.current.scrollTop - chatRef.current.clientHeight < 100;
          
          // Scroll to the bottom if near the bottom
          if (isNearBottom) {
            chatRef.current.scrollTop = chatRef.current.scrollHeight;
          }
        }
      }, 100);
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };
  
  useEffect(() => {
    // 페이지가 로드되면 자동으로 스크롤을 맨 아래로 내린다
    if (chatRef.current) {
      setTimeout(() => {
        chatRef.current!.scrollTop = chatRef.current!.scrollHeight;
      }, 0); // DOM이 완전히 렌더링된 후 실행
    }
  }, []); // 빈 배열을 의존성으로 설정하여 페이지 로드 시 한 번만 실행
  const getUserColor = async (id: string): Promise<string> => {
    try {
      // Query the Firestore database for the user's rating
      const userQuery = query(collection(db, 'users'), where('id', '==', id));
      const userSnapshot = await getDocs(userQuery);
  
      if (!userSnapshot.empty) {
        const userData = userSnapshot.docs[0].data();
        const rating = userData.rating;
  
        // If a valid rating is found, use the rating color
        if (rating !== undefined) {
          return ratingColor(Number(rating) || 0);
        }
      }
  
      
    } catch (error) {
      console.error('Error fetching user color:', error);
      return 'white'; // Default color in case of an error
    }
  };
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };
  
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const lines = e.target.value.split('\n').length;
    setRows(Math.min(lines, 100));
  };

  // Open options menu (used by three-dot button and right-click)
  const handleOpenOptions = (e: React.MouseEvent, msgId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setShowOptionsForMessage(msgId);
    setShowReactionPickerForMessage(null);
  };

  if (isMember === null) return <LoadingMessage>Loading Monoid...</LoadingMessage>;
  if (!isMember) return <ErrorMessage>You are not a member of this chat!</ErrorMessage>;

  const handleChangeName = async () => {
    if (!newMonoidName.trim() || !monoidId) return;
    if (newMonoidName.trim().length > 35) {
      alert('Monoid name must be shorter than 35 characters.');
      return;
    }
  
    try {
      const monoidDocRef = doc(collection(db, 'monoids'), monoidId);
      await updateDoc(monoidDocRef, { name: newMonoidName.trim() });
      setMonoidName(newMonoidName.trim());
      setIsEditingName(false);
      setNewMonoidName('');
    } catch (error) {
      console.error('Error updating monoid name:', error);
    }
  };

  const handleInvite = async (event: React.MouseEvent<HTMLButtonElement, MouseEvent>): Promise<void> => {
  event.preventDefault();
  if (!inviteInput.trim() || !monoidId) {
    setInviteError('Please enter a valid email or nickname.');
    return;
  }

  try {
    setInviteError('');

    // Check if the invited user exists
    const usersQuery = query(
      collection(db, 'users'),
      where('nickname', '==', inviteInput.trim())
    );
    const userSnapshot = await getDocs(usersQuery);

    if (userSnapshot.empty) {
      setInviteError('User not found.');
      return;
    }

    const userToInvite = userSnapshot.docs[0];
    const userId = userToInvite.data().id;

    // Check if already a member
    const memberDoc = doc(db, 'monoids', monoidId, 'members', userId);
    const memberSnap = await getDoc(memberDoc);
    if (memberSnap.exists()) {
      setInviteError('User is already a member.');
      return;
    }

    // Check max members
    const membersSnap = await getDocs(collection(db, 'monoids', monoidId, 'members'));
    if (membersSnap.size >= 15) {
      setInviteError('This monoid already has the maximum number of members (15).');
      return;
    }

    // Add member to subcollection
    await updateDoc(doc(db, 'monoids', monoidId), {}); // Ensure monoid exists
    await updateDoc(memberDoc, {
      id: userId,
      nickname: userToInvite.data().nickname || 'Unknown'
    });

    setMembers(prev => [
      ...prev,
      { id: userId, name: userToInvite.data().nickname || 'Unknown' }
    ]);
    setInviteInput('');
    setInviteError('');
    setIsInviting(false);
  } catch (error) {
    console.error('Error inviting user:', error);
    setInviteError('An error occurred while inviting the user.');
  }
};


 
  return (
    <>
    <ReadReceiptPrompt open={promptOpen} onChoose={chooseReadReceipts} />
    <SideMenu coinCount={coinCount} />
    <PageShell>
      <Sidebar>
      <SidebarTitle>
  {monoidName}
  <ChangeNameButton onClick={() => setIsEditingName(true)}>

<EditIcon></EditIcon>
</ChangeNameButton>
</SidebarTitle>
{members.length > 0 ? (
    members.map((member) => (
      <MemberItem key={member.id} onClick={() => handleMemberClick(member.id)}>
        <RatedNickname uid={member.id} name={member.name} />
      </MemberItem>
    ))
        ) : (
          <NoMembersMessage>No Members Found</NoMembersMessage>
        )}
{!isDM && (
    <BlueButton onClick={() => setIsInviting(true)}>
      Add member(s)
    </BlueButton>
  )}
    {isEditingName && (
        <div
            style={{
                position: 'fixed',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                background: '#fff',
                padding: '20px',
                borderRadius: '10px',
                boxShadow: '0 4px 10px rgba(0, 0, 0, 0.3)',
                zIndex: 2000, // Ensure it appears above everything else
            }}
        >
            <input
                type="text"
                value={newMonoidName}
                onChange={(e) => setNewMonoidName(e.target.value)}
                placeholder="Enter new monoid name"
                style={{
                    marginBottom: '10px',
                    padding: '5px',
                    width: '100%',
                    borderRadius: '5px', // Rounded corners for the input
                    border: '1px solid #ccc',
                }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <button
                    onClick={handleChangeName}
                    style={{
                        padding: '5px 10px',
                        background: '#4CAF50',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '5px',
                        cursor: 'pointer',
                    }}
                >
                    Save
                </button>
                <button
                    onClick={() => setIsEditingName(false)}
                    style={{
                        padding: '5px 10px',
                        background: '#f44336',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '5px',
                        cursor: 'pointer',
                    }}
                >
                    Cancel
                </button>
            </div>
        </div>
    )}
      </Sidebar>
      <ChatWrapper>
 
<ChatBox ref={chatRef}>
{loadingMore && <div style={{ textAlign: 'center', padding: '10px' }}>Loading older messages...</div>}
  {messages.map((msg, index) => (
    <MessageRow key={msg.id}>
    <Message 
    isNewest={index === messages.length - 1} // Highlights newest message at bottom
    onContextMenu={(e) => handleOpenOptions(e, msg.id)}
  >
{reactionModal.isOpen && (
  <ModalOverlay onClick={() => setReactionModal({ isOpen: false, emoji: '', userIds: [] })}>
    <ModalContent onClick={(e) => e.stopPropagation()}>
      <ModalCloseButton onClick={() => setReactionModal({ isOpen: false, emoji: '', userIds: [] })}>
        ×
      </ModalCloseButton>
      <ModalTitle>
        {reactionModal.emoji} Reactions ({reactionModal.userIds.length})
      </ModalTitle>
      <div>
        {reactionModal.userIds.map((userId) => (
          <div key={userId} style={{ margin: '5px 0', color: userColors[userId] || 'white' }}>
            <RatedNickname
              uid={userId}
              name={userNicknames[userId] || NAMELESS_SCHOLAR}
            />
          </div>
        ))}
      </div>
    </ModalContent>
  </ModalOverlay>
)}
      <MessageMeta style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
  <div style={{ display: 'flex', alignItems: 'center' }}>
    <strong>
      <RatedNickname
        uid={msg.authorId}
        name={userNicknames[msg.authorId] || msg.nickname || NAMELESS_SCHOLAR}
      />
    </strong>
    <small style={{ marginLeft: '10px' }}>
      {msg.timestamp?.toDate().toLocaleString() || 'sending...'}
    </small>

    {/* Reactions should appear in the same line as the timestamp */}
    {msg.reactions && Object.keys(msg.reactions).length > 0 && (
      <ReactionsContainer style={{ marginLeft: '10px' }}>
        {Object.entries(msg.reactions).map(([emoji, userIds]) => (
          <ReactionWithTooltip
            key={emoji}
            emoji={emoji}
            userIds={userIds}
            messageId={msg.id}
            onReactionClick={() => handleReaction(msg.id, emoji)}
          />
        ))}
      </ReactionsContainer>
    )}
  </div>

  <MoreOptionsButton
    onClick={(e) => {
      e.stopPropagation();
      setShowOptionsForMessage(msg.id);
      setShowReactionPickerForMessage(null);
    }}
  >
    ⋮
  </MoreOptionsButton>
</MessageMeta>

     

      {/* Message Content - Always Visible */}
      {editingMessageId === msg.id ? (
        <>
          <textarea
            value={editInput}
            onChange={(e) => setEditInput(e.target.value)}
            style={{
              width: '100%',
              minHeight: '60px',
              padding: '8px',
              borderRadius: '4px',
              border: '1px solid #555',
              backgroundColor: '#333',
              color: '#fff',
              marginBottom: '8px',
            }}
          />
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <button 
              onClick={handleUpdateMessage}
              style={{
                padding: '5px 10px',
                background: '#4CAF50',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Save
            </button>
            <button 
              onClick={() => setEditingMessageId(null)}
              style={{
                padding: '5px 10px',
                background: '#f44336',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <MessageContent>
          <ChatMessageBody content={msg.content} />
          <AttachmentList attachments={msg.attachments} />
        </MessageContent>
      )}
      {/* Options Menu - Only for clicked message */}
      {showOptionsForMessage === msg.id && (
  <OptionsMenu
    className="options-menu"
    ref={optionsMenuRef}
    onClick={(e) => e.stopPropagation()}
  >
    {user?.uid === msg.authorId && (
      <>
        <OptionItem onClick={() => handleEditMessage(msg)}>Edit</OptionItem>
        <OptionItem onClick={() => handleDeleteMessage(msg.id)}>Delete</OptionItem>
      </>
    )}
    {user && msg.content.trim() && (
      <OptionItem onClick={() => void handleSaveUtterance(msg)}>
        {t("chat.saveUtterance")}
      </OptionItem>
    )}
    <OptionItem
      onClick={() => {
        setShowReactionPickerForMessage(msg.id);
        setShowOptionsForMessage(null);
      }}
    >
      React
    </OptionItem>
  </OptionsMenu>
)}


      {/* Reactions Display */}
    

      {/* Reaction Picker - Only for clicked message */}
      {showReactionPickerForMessage === msg.id && (
        <ReactionPicker className="options-menu">
          {emojis.map(emoji => (
            <EmojiButton 
              key={emoji} 
              onClick={(e) => {
                e.stopPropagation();
                handleReaction(msg.id, emoji);
              }}
            >
              {emoji}
            </EmojiButton>
          ))}
        </ReactionPicker>
      )}
    </Message>
    <MessageReadCount
      show={showReadCounts}
      count={readerCount(msg.readBy, msg.authorId)}
      isOwn={user?.uid === msg.authorId}
    />
    </MessageRow>
  ))}
</ChatBox>
  <InputWrapper>
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
    <AttachProblemWidget
      placement="up"
      onAttach={(problem) => {
        setInput((current) => appendProblemLink(current, problem));
        setRows((current) => Math.min(current + 1, 100));
      }}
    />
    <MessageInput
      value={input}
      onChange={handleInputChange}
      onKeyDown={handleKeyDown}
      rows={rows}
      placeholder={`Message ${monoidName}`}
    />
    <SendButton onClick={handleSend}>Send</SendButton>
    </div>
  </InputWrapper>
</ChatWrapper>
    </PageShell>
{isInviting && (
  <div
    style={{
      position: 'fixed',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      background: '#fff',
      padding: '20px',
      borderRadius: '10px',
      boxShadow: '0 4px 10px rgba(0, 0, 0, 0.3)',
      zIndex: 2000,
    }}
  >
    <input
      type="text"
      value={inviteInput}
      onChange={(e) => setInviteInput(e.target.value)}
      placeholder="Enter nickname"
      style={{
        marginBottom: '10px',
        padding: '5px',
        width: '100%',
        borderRadius: '5px',
        border: '1px solid #ccc',
      }}
    />
    {inviteError && <p style={{ color: 'red' }}>{inviteError}</p>}
    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
      <button
        onClick={handleInvite}
        style={{
          padding: '5px 10px',
          background: '#4CAF50',
          color: '#fff',
          border: 'none',
          borderRadius: '5px',
          cursor: 'pointer',
        }}
      >
        Invite
      </button>
      <button
        onClick={() => setIsInviting(false)}
        style={{
          padding: '5px 10px',
          background: '#f44336',
          color: '#fff',
          border: 'none',
          borderRadius: '5px',
          cursor: 'pointer',
        }}
      >
        Cancel
      </button>
    </div>
  </div>
)}

    </>
  );
};

export default Monoids;
