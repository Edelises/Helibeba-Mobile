'use client';

// BebaSquadPage — mirrors BebaSquadView.swift
// Topics → Posts → Comments navigation hierarchy
// Tables: beba_squad_topics, beba_squad_posts, beba_squad_likes/dislikes, beba_squad_comments
import { useState, useEffect, useCallback } from 'react';
import {
  Users, Plus, ChevronRight, Heart, ThumbsDown, MessageCircle, ArrowLeft, Send,
  Trophy, X, Flag, MoreHorizontal, Pencil, Trash2, UserX, CheckCircle, CornerDownRight,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useUser } from '@/contexts/UserContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRouter } from 'next/navigation';

// Mirrors iOS SquadTopic (BebaSquadView.swift:129-138) — DO NOT change field names.
// `topic` is the actual topic title; `category` is the broader grouping ("Pregnancy Journey", etc).
// `subcategory` is rarely set. `description` is shown beneath the title on the card.
interface SquadTopic {
  id: string;
  category: string;                  // grouping bucket (used for emoji + section header)
  subcategory?: string | null;
  topic: string;                     // actual topic title shown to user
  description?: string | null;       // 1-2 line preview text under the title
  tags?: string | null;
  week_relevant?: number | null;
  is_custom?: boolean;
  language?: string | null;
  creator_id?: string | null;
  creator_first_name?: string | null;
  creator_last_name?: string | null;
  created_at?: string;
  post_count?: number;
  comment_count?: number;
}

interface SquadPost {
  id: string;
  topic_id: string;
  user_id: string;
  title: string;
  content: string;
  is_pinned?: boolean;
  created_at: string;
  edited_at?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  user_type?: string | null;
  language?: string | null;
  user_avatar_url?: string | null;
  like_count?: number;
  dislike_count?: number;
  comment_count?: number;
}

// Mirrors iOS SquadComment (BebaSquadView.swift:251) — threaded comments support replies
// via parent_comment_id + depth. is_solution marks a comment chosen by the post author
// as the accepted answer.
interface SquadComment {
  id: string;
  post_id: string;
  user_id: string;
  parent_comment_id?: string | null;     // null = top-level, otherwise the parent comment id
  content: string;
  is_solution?: boolean;
  solution_votes?: number;
  created_at: string;
  edited_at?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  user_type?: string | null;
  language?: string | null;
  depth?: number;                         // 0 = top-level, 1 = reply (matches iOS / web)
  user_avatar_url?: string | null;
}

// Matches the `beba_squad_top_contributors` Supabase VIEW (script #35)
interface TopContributor {
  id: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  total_points: number;
  posts_count?: number;
  comments_count?: number;
  likes_received?: number;
  solutions_count?: number;
}

type SquadFilter = 'all' | 'app' | 'custom';

// Module-scope language map — full English names used by beba_squad_topics.language.
// CRITICAL: must match iOS squadLangName() in BebaSquadView.swift:25-32 EXACTLY,
// otherwise queries return zero rows. Note Chinese is "Mandarin Chinese" not "Chinese".
const SQUAD_LANG_MAP: Record<string, string> = {
  en: 'English', es: 'Spanish', fr: 'French', de: 'German',
  pt: 'Portuguese', zh: 'Mandarin Chinese', ja: 'Japanese', ko: 'Korean',
  ar: 'Arabic', hi: 'Hindi', ur: 'Urdu', ru: 'Russian',
  ro: 'Romanian', sw: 'Swahili',
};

// Category → emoji map. Mirrors iOS categoryEmoji() in BebaSquadView.swift:35-49
// EXACTLY — these are the actual category names seeded in the database.
function categoryEmoji(cat: string): string {
  const map: Record<string, string> = {
    'Pregnancy Journey':   '🤰',
    'Labour & Birth':      '👶',
    'Baby Development':    '🌱',
    'Breastfeeding':       '🤱',
    'Postpartum Recovery': '🌸',
    'Mental Wellbeing':    '🧠',
    'Relationships':       '❤️',
    'Nutrition & Health':  '🥗',
    'Sleep':               '😴',
    'General':             '💬',
  };
  return map[cat] || '💬';
}

// Small downward chevron used by collapsible category headers.
// Rotates 180° when isOpen. Tailwind-only — no lucide import needed.
function ChevronDownSmall({ isOpen }: { isOpen: boolean }) {
  return (
    <span
      className={`inline-block text-[10px] text-[#4A2C2A]/40 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
      aria-hidden
    >
      ▾
    </span>
  );
}

// Relative age helper for topic cards — shows "Nd ago" using created_at when present.
function relativeAge(topic: { created_at?: string }, t: (k: string) => string): string {
  if (!topic.created_at) return '';
  const diff = (Date.now() - new Date(topic.created_at).getTime()) / 1000;
  if (diff < 60)    return t('notifications.justNow');
  if (diff < 3600)  return `${Math.floor(diff / 60)}${t('notifications.minutesAgo')}`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}${t('notifications.hoursAgo')}`;
  return `${Math.floor(diff / 86400)}${t('notifications.daysAgo')}`;
}

// Localised relative timestamp — needs t() since "just now"/"m ago" change per language
function relativeTime(iso: string, t: (k: string) => string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60)    return t('notifications.justNow');
  if (diff < 3600)  return `${Math.floor(diff / 60)}${t('notifications.minutesAgo')}`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}${t('notifications.hoursAgo')}`;
  return `${Math.floor(diff / 86400)}${t('notifications.daysAgo')}`;
}

export default function BebaSquadPage() {
  const { user } = useUser();
  const { t, language } = useLanguage();
  const router = useRouter();

  const isPremium = user?.isPremium || user?.role === 'admin' || user?.role === 'master_admin';
  const isRegistered = !!user?.isRegistered;

  // Navigation state (replaces NavigationStack + selectedTopic/Post bindings)
  const [selectedTopic, setSelectedTopic] = useState<SquadTopic | null>(null);
  const [selectedPost, setSelectedPost] = useState<SquadPost | null>(null);

  // Topics list state
  const [topics, setTopics] = useState<SquadTopic[]>([]);
  const [filter, setFilter] = useState<SquadFilter>('all');
  const [categorySearch, setCategorySearch] = useState('');
  const [loadingTopics, setLoadingTopics] = useState(true);
  const [showCreateTopic, setShowCreateTopic] = useState(false);
  const [newTopicCategory, setNewTopicCategory] = useState('');
  const [savingTopic, setSavingTopic] = useState(false);

  // Posts list state
  const [posts, setPosts] = useState<SquadPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostContent, setNewPostContent] = useState('');
  const [savingPost, setSavingPost] = useState(false);

  // Comments state
  const [comments, setComments] = useState<SquadComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  // Reply state — threaded comments (matches iOS replyToCommentId + replyToAuthorName)
  const [replyTo, setReplyTo] = useState<{ id: string; authorName: string } | null>(null);

  // User's post like/dislike reactions
  const [didLikePost, setDidLikePost] = useState(false);
  const [didDislikePost, setDidDislikePost] = useState(false);
  // Note: post like_count is already on the post; dislike_count added below via loadPosts.

  // Inline edit comment state
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentDraft, setEditCommentDraft] = useState('');

  // Confirm-delete-comment dialog (which comment id is awaiting confirm)
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);

  // Open overflow menu — which comment id has its "•••" menu expanded
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Edit post sheet
  const [showEditPost, setShowEditPost] = useState(false);
  const [editPostTitle, setEditPostTitle] = useState('');
  const [editPostContent, setEditPostContent] = useState('');
  const [savingEditPost, setSavingEditPost] = useState(false);
  const [confirmDeletePost, setConfirmDeletePost] = useState(false);

  // Report sheet — for post or comment, matches iOS reportSheet
  const [reportOpen, setReportOpen] = useState(false);
  const [reportContentType, setReportContentType] = useState<'post' | 'comment'>('post');
  const [reportContentId, setReportContentId] = useState<string>('');
  const [reportedUserId, setReportedUserId] = useState<string>('');
  const [reportReasons, setReportReasons] = useState<Set<string>>(new Set());
  const [reportNotes, setReportNotes] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Block user confirmation
  const [blockTarget, setBlockTarget] = useState<{ id: string; name: string } | null>(null);

  // Toast (post updated / reported / blocked confirmations)
  const [toast, setToast] = useState<string | null>(null);
  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  // Top contributors podium state — opened from Trophy button
  const [showContributors, setShowContributors] = useState(false);
  const [contributors, setContributors] = useState<TopContributor[]>([]);
  const [loadingContributors, setLoadingContributors] = useState(false);

  // Expanded category sections — iOS pattern: collapsible with chevron, first one auto-expanded
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());
  const toggleCat = (cat: string) => {
    setExpandedCats(prev => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat); else next.add(cat);
      return next;
    });
  };

  // Hoisted module-scope constant — see SQUAD_LANG_MAP above. Reference inline to avoid re-renders.


  // ── Load topics — mirrors iOS fetchTopicsWithFilter exactly.
  // 3-tier language fallback (NEVER mixed):
  //   Tier 1: full language name ("English", "Portuguese", …)
  //   Tier 2: 2-letter code ("en", "pt", …) — if Tier 1 returns 0 rows
  //   Tier 3: language IS NULL (universal topics) — last resort
  // Custom topics are NOT language-filtered (matches iOS).
  const loadTopics = useCallback(async () => {
    setLoadingTopics(true);
    const langName = SQUAD_LANG_MAP[language] || 'English';
    // iOS topicCols (BebaSquadView.swift:975) — must include `topic`, `description`,
    // and creator fields so the card can render the actual title + author chip.
    const TOPIC_COLS = 'id, category, subcategory, topic, description, tags, week_relevant, is_custom, created_at, creator_id, creator_first_name, creator_last_name, language';

    // Helper: run a single exact-match language query
    async function runLang(lang: string, customFilter: boolean | null) {
      let q = supabase.from('beba_squad_topics')
        .select(TOPIC_COLS)
        .eq('language', lang);
      if (customFilter !== null) q = q.eq('is_custom', customFilter);
      const { data } = await q.order('created_at', { ascending: false });
      return (data || []) as SquadTopic[];
    }

    // Helper: run null-language fallback
    async function runNullLang(customFilter: boolean | null) {
      let q = supabase.from('beba_squad_topics')
        .select(TOPIC_COLS)
        .is('language', null);
      if (customFilter !== null) q = q.eq('is_custom', customFilter);
      const { data } = await q.order('created_at', { ascending: false });
      return (data || []) as SquadTopic[];
    }

    let rows: SquadTopic[] = [];

    if (filter === 'custom') {
      // Custom topics — no language filter (matches iOS)
      const { data } = await supabase.from('beba_squad_topics')
        .select(TOPIC_COLS)
        .eq('is_custom', true)
        .order('created_at', { ascending: false });
      rows = (data || []) as SquadTopic[];
    } else {
      const customFilter = filter === 'app' ? false : null;

      // Tier 1: full language name
      rows = await runLang(langName, customFilter);

      // Tier 2: 2-letter code if Tier 1 empty AND code differs from full name
      if (rows.length === 0 && langName !== language) {
        rows = await runLang(language, customFilter);
      }

      // Tier 3: universal (null language)
      if (rows.length === 0) {
        rows = await runNullLang(customFilter);
      }
    }

    setTopics(rows);
    setLoadingTopics(false);
  }, [language, filter]);

  useEffect(() => { loadTopics(); }, [loadTopics]);

  // ── Load posts for selected topic ─────────────────────────────────────────
  // Fetches the full schema (author info + edited_at) and filters out blocked users
  // client-side — matches iOS loadPosts in BebaSquadView.swift.
  const loadPosts = useCallback(async (topicId: string) => {
    setLoadingPosts(true);

    // Blocked users — filter feed client-side (matches iOS, App Store 1.2 UGC)
    let blockedIds = new Set<string>();
    if (user?.id) {
      const { data: blocks } = await supabase.from('blocked_users')
        .select('blocked_id').eq('blocker_id', user.id);
      blockedIds = new Set((blocks || []).map((b: { blocked_id: string }) => b.blocked_id));
    }

    const { data } = await supabase.from('beba_squad_posts')
      .select('id, topic_id, user_id, title, content, is_pinned, created_at, edited_at, first_name, last_name, user_type, language, user_avatar_url, like_count, dislike_count, comment_count')
      .eq('topic_id', topicId)
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });
    let rows = (data || []) as SquadPost[];
    if (blockedIds.size > 0) rows = rows.filter(p => !blockedIds.has(p.user_id));
    setPosts(rows);

    if (user?.id && user.isRegistered) {
      const { data: likes } = await supabase.from('beba_squad_likes')
        .select('post_id').eq('user_id', user.id);
      setLikedIds(new Set((likes || []).map((l: { post_id: string }) => l.post_id)));
    }
    setLoadingPosts(false);
  }, [user?.id, user?.isRegistered]);

  useEffect(() => {
    if (selectedTopic && !selectedPost) loadPosts(selectedTopic.id);
  }, [selectedTopic, selectedPost, loadPosts]);

  // ── Load comments for selected post ────────────────────────────────────────
  // Comment vote counts per comment id (loaded in parallel with comments)
  const [commentLikeCounts, setCommentLikeCounts] = useState<Record<string, number>>({});
  const [commentDislikeCounts, setCommentDislikeCounts] = useState<Record<string, number>>({});
  // User's vote state per comment — Set of comment ids the current user liked/disliked
  const [likedCommentIds, setLikedCommentIds] = useState<Set<string>>(new Set());
  const [dislikedCommentIds, setDislikedCommentIds] = useState<Set<string>>(new Set());

  const loadComments = useCallback(async (postId: string) => {
    setLoadingComments(true);

    // Fetch blocked user IDs first — App Store 1.2 UGC requirement: remove blocked
    // users' content from the feed instantly (matches iOS loadComments).
    let blockedIds = new Set<string>();
    if (user?.id) {
      const { data: blocks } = await supabase.from('blocked_users')
        .select('blocked_id').eq('blocker_id', user.id);
      blockedIds = new Set((blocks || []).map((b: { blocked_id: string }) => b.blocked_id));
    }

    const { data: commentRows } = await supabase.from('beba_squad_comments')
      .select('id, post_id, user_id, parent_comment_id, content, is_solution, solution_votes, created_at, edited_at, first_name, last_name, user_type, language, depth, user_avatar_url')
      .eq('post_id', postId)
      .order('created_at', { ascending: true });
    let list = (commentRows || []) as SquadComment[];
    if (blockedIds.size > 0) list = list.filter(c => !blockedIds.has(c.user_id));
    setComments(list);

    // ── Comment likes/dislikes — match iOS pattern ──
    // 1. Count per comment (head:true gives just the count)
    // 2. Load current user's vote state for these comments
    if (list.length > 0) {
      const ids = list.map(c => c.id);
      const [likeAll, dislikeAll] = await Promise.all([
        supabase.from('beba_squad_comment_likes').select('comment_id').in('comment_id', ids),
        supabase.from('beba_squad_comment_dislikes').select('comment_id').in('comment_id', ids),
      ]);
      // Build count maps
      const likeCounts: Record<string, number> = {};
      const dislikeCounts: Record<string, number> = {};
      for (const r of (likeAll.data || []) as { comment_id: string }[]) {
        likeCounts[r.comment_id] = (likeCounts[r.comment_id] || 0) + 1;
      }
      for (const r of (dislikeAll.data || []) as { comment_id: string }[]) {
        dislikeCounts[r.comment_id] = (dislikeCounts[r.comment_id] || 0) + 1;
      }
      setCommentLikeCounts(likeCounts);
      setCommentDislikeCounts(dislikeCounts);

      // Per-user vote state
      if (user?.id && user.isRegistered) {
        const [{ data: myLikes }, { data: myDislikes }] = await Promise.all([
          supabase.from('beba_squad_comment_likes')
            .select('comment_id')
            .eq('user_id', user.id)
            .in('comment_id', ids),
          supabase.from('beba_squad_comment_dislikes')
            .select('comment_id')
            .eq('user_id', user.id)
            .in('comment_id', ids),
        ]);
        setLikedCommentIds(new Set((myLikes || []).map(r => r.comment_id as string)));
        setDislikedCommentIds(new Set((myDislikes || []).map(r => r.comment_id as string)));
      }
    } else {
      setCommentLikeCounts({});
      setCommentDislikeCounts({});
      setLikedCommentIds(new Set());
      setDislikedCommentIds(new Set());
    }

    setLoadingComments(false);
  }, [user?.id, user?.isRegistered]);

  // Toggle like on a comment — also removes any existing dislike (mutually exclusive)
  const toggleCommentLike = async (commentId: string) => {
    if (!user?.id || !user.isRegistered) { router.push('/login'); return; }
    const isLiked = likedCommentIds.has(commentId);

    // Optimistic UI
    setLikedCommentIds(prev => {
      const n = new Set(prev);
      isLiked ? n.delete(commentId) : n.add(commentId);
      return n;
    });
    setCommentLikeCounts(prev => ({
      ...prev,
      [commentId]: (prev[commentId] || 0) + (isLiked ? -1 : 1),
    }));
    // If user was disliking, clear that too
    if (!isLiked && dislikedCommentIds.has(commentId)) {
      setDislikedCommentIds(prev => { const n = new Set(prev); n.delete(commentId); return n; });
      setCommentDislikeCounts(prev => ({ ...prev, [commentId]: Math.max(0, (prev[commentId] || 1) - 1) }));
      await supabase.from('beba_squad_comment_dislikes').delete()
        .eq('comment_id', commentId).eq('user_id', user.id);
    }

    if (isLiked) {
      await supabase.from('beba_squad_comment_likes').delete()
        .eq('comment_id', commentId).eq('user_id', user.id);
    } else {
      await supabase.from('beba_squad_comment_likes').insert({
        comment_id: commentId,
        user_id: user.id,
      });
    }
  };

  const toggleCommentDislike = async (commentId: string) => {
    if (!user?.id || !user.isRegistered) { router.push('/login'); return; }
    const isDisliked = dislikedCommentIds.has(commentId);

    setDislikedCommentIds(prev => {
      const n = new Set(prev);
      isDisliked ? n.delete(commentId) : n.add(commentId);
      return n;
    });
    setCommentDislikeCounts(prev => ({
      ...prev,
      [commentId]: (prev[commentId] || 0) + (isDisliked ? -1 : 1),
    }));
    // Clear any existing like
    if (!isDisliked && likedCommentIds.has(commentId)) {
      setLikedCommentIds(prev => { const n = new Set(prev); n.delete(commentId); return n; });
      setCommentLikeCounts(prev => ({ ...prev, [commentId]: Math.max(0, (prev[commentId] || 1) - 1) }));
      await supabase.from('beba_squad_comment_likes').delete()
        .eq('comment_id', commentId).eq('user_id', user.id);
    }

    if (isDisliked) {
      await supabase.from('beba_squad_comment_dislikes').delete()
        .eq('comment_id', commentId).eq('user_id', user.id);
    } else {
      await supabase.from('beba_squad_comment_dislikes').insert({
        comment_id: commentId,
        user_id: user.id,
      });
    }
  };

  useEffect(() => {
    if (selectedPost) loadComments(selectedPost.id);
  }, [selectedPost, loadComments]);

  // Fetch the current user's reactions for the selected post (like + dislike).
  // Matches iOS fetchMyPostReactions — needed so the heart fills + dislike count is accurate.
  useEffect(() => {
    if (!selectedPost || !user?.id) { setDidLikePost(false); setDidDislikePost(false); return; }
    (async () => {
      const [{ data: likes }, { data: dislikes }] = await Promise.all([
        supabase.from('beba_squad_likes')
          .select('post_id').eq('post_id', selectedPost.id).eq('user_id', user.id),
        supabase.from('beba_squad_dislikes')
          .select('post_id').eq('post_id', selectedPost.id).eq('user_id', user.id),
      ]);
      setDidLikePost((likes || []).length > 0);
      setDidDislikePost((dislikes || []).length > 0);
    })();
  }, [selectedPost, user?.id]);

  // ── Toggle dislike on a post (mutually exclusive with like — matches iOS) ──
  const togglePostDislike = async (post: SquadPost) => {
    if (!user?.id || !isRegistered) { router.push('/login'); return; }
    if (didDislikePost) {
      setDidDislikePost(false);
      setPosts(prev => prev.map(p => p.id === post.id ? { ...p, dislike_count: Math.max(0, (p.dislike_count || 1) - 1) } : p));
      setSelectedPost(prev => prev && prev.id === post.id ? { ...prev, dislike_count: Math.max(0, (prev.dislike_count || 1) - 1) } : prev);
      await supabase.from('beba_squad_dislikes').delete().eq('post_id', post.id).eq('user_id', user.id);
    } else {
      // Remove existing like if present
      if (didLikePost) {
        setDidLikePost(false);
        setPosts(prev => prev.map(p => p.id === post.id ? { ...p, like_count: Math.max(0, (p.like_count || 1) - 1) } : p));
        setSelectedPost(prev => prev && prev.id === post.id ? { ...prev, like_count: Math.max(0, (prev.like_count || 1) - 1) } : prev);
        await supabase.from('beba_squad_likes').delete().eq('post_id', post.id).eq('user_id', user.id);
        setLikedIds(prev => { const n = new Set(prev); n.delete(post.id); return n; });
      }
      setDidDislikePost(true);
      setPosts(prev => prev.map(p => p.id === post.id ? { ...p, dislike_count: (p.dislike_count || 0) + 1 } : p));
      setSelectedPost(prev => prev && prev.id === post.id ? { ...prev, dislike_count: (prev.dislike_count || 0) + 1 } : prev);
      await supabase.from('beba_squad_dislikes').insert({ post_id: post.id, user_id: user.id });
    }
  };

  // ── Load top contributors from the Supabase VIEW (matches iOS loadContributors) ──
  const loadContributors = useCallback(async () => {
    setLoadingContributors(true);
    try {
      const { data } = await supabase
        .from('beba_squad_top_contributors')
        .select('*')
        .order('total_points', { ascending: false })
        .limit(20);
      setContributors((data as unknown as TopContributor[]) || []);
    } finally {
      setLoadingContributors(false);
    }
  }, []);

  // Auto-refresh contributors when sheet opens (matches iOS fresh-rankings behavior)
  useEffect(() => {
    if (showContributors) loadContributors();
  }, [showContributors, loadContributors]);

  // ── Like a post (mutually exclusive with dislike — matches iOS) ──────────
  const toggleLike = async (post: SquadPost) => {
    if (!user?.id || !isRegistered) { router.push('/login'); return; }
    const liked = likedIds.has(post.id);
    // If currently disliked, remove the dislike first (mutual exclusivity)
    if (!liked && didDislikePost) {
      setDidDislikePost(false);
      setPosts(prev => prev.map(p => p.id === post.id ? { ...p, dislike_count: Math.max(0, (p.dislike_count || 1) - 1) } : p));
      setSelectedPost(prev => prev && prev.id === post.id ? { ...prev, dislike_count: Math.max(0, (prev.dislike_count || 1) - 1) } : prev);
      await supabase.from('beba_squad_dislikes').delete().eq('post_id', post.id).eq('user_id', user.id);
    }
    if (liked) {
      setLikedIds(prev => { const n = new Set(prev); n.delete(post.id); return n; });
      setDidLikePost(false);
      setSelectedPost(prev => prev && prev.id === post.id ? { ...prev, like_count: Math.max(0, (prev.like_count || 1) - 1) } : prev);
      setPosts(prev => prev.map(p => p.id === post.id ? { ...p, like_count: Math.max(0, (p.like_count || 1) - 1) } : p));
      await supabase.from('beba_squad_likes').delete().eq('post_id', post.id).eq('user_id', user.id);
    } else {
      setLikedIds(prev => new Set([...prev, post.id]));
      setDidLikePost(true);
      setPosts(prev => prev.map(p => p.id === post.id ? { ...p, like_count: (p.like_count || 0) + 1 } : p));
      setSelectedPost(prev => prev && prev.id === post.id ? { ...prev, like_count: (prev.like_count || 0) + 1 } : prev);
      await supabase.from('beba_squad_likes').insert({ post_id: post.id, user_id: user.id });
    }
  };

  // ── Create topic ─────────────────────────────────────────────────────────
  // iOS inserts: category, topic, description, isCustom=true, language, creatorId.
  // For the simple mobile flow we treat the entered text as both the topic title and
  // the category bucket so the row is well-formed.
  const createTopic = async () => {
    if (!newTopicCategory.trim() || !user?.id || savingTopic) return;
    setSavingTopic(true);
    const langName = SQUAD_LANG_MAP[language] || 'English';
    const title = newTopicCategory.trim();
    const { data } = await supabase.from('beba_squad_topics').insert({
      category: 'General',           // bucket — keeps custom topics groupable on the list
      topic: title,                  // actual topic title shown to users
      description: null,
      language: langName,
      is_custom: true,
      creator_id: user.id,
      creator_first_name: user.firstName || null,
      creator_last_name:  user.lastName  || null,
    }).select(TOPIC_COLS_INSERT).single();
    if (data) setTopics(prev => [data as SquadTopic, ...prev]);
    setNewTopicCategory('');
    setShowCreateTopic(false);
    setSavingTopic(false);
  };

  // Same columns as TOPIC_COLS but defined at component scope so createTopic can use it.
  const TOPIC_COLS_INSERT = 'id, category, subcategory, topic, description, tags, week_relevant, is_custom, created_at, creator_id, creator_first_name, creator_last_name, language';

  // ── Create post ──────────────────────────────────────────────────────────
  const createPost = async () => {
    if (!newPostTitle.trim() || !newPostContent.trim() || !user?.id || !selectedTopic || savingPost) return;
    setSavingPost(true);
    const { data } = await supabase.from('beba_squad_posts').insert({
      topic_id: selectedTopic.id,
      user_id: user.id,
      title: newPostTitle.trim(),
      content: newPostContent.trim(),
      platform: 'mobile',
    }).select('id, topic_id, user_id, title, content, is_pinned, created_at, like_count, dislike_count, comment_count').single();
    if (data) setPosts(prev => [data, ...prev]);
    setNewPostTitle(''); setNewPostContent('');
    setShowCreatePost(false);
    setSavingPost(false);
  };

  // ── Send comment (or reply when replyTo is set) ──────────────────────────
  // Matches iOS submitComment in BebaSquadView.swift: writes full author info +
  // depth (0 = top-level, 1 = reply) + parent_comment_id.
  const sendComment = async () => {
    if (!newComment.trim() || !user?.id || !selectedPost || sendingComment) return;
    setSendingComment(true);
    const depth = replyTo ? 1 : 0;
    const langName = SQUAD_LANG_MAP[language] || 'English';
    const { data } = await supabase.from('beba_squad_comments').insert({
      post_id: selectedPost.id,
      user_id: user.id,
      parent_comment_id: replyTo?.id ?? null,
      content: newComment.trim(),
      depth,
      is_solution: false,
      solution_votes: 0,
      first_name: user.firstName || 'Mama',
      last_name:  user.lastName  || null,
      user_type:  user.role || 'free',
      language:   langName,
      user_avatar_url: user.avatarUrl || null,
      platform: 'mobile',
    }).select('id, post_id, user_id, parent_comment_id, content, is_solution, solution_votes, created_at, edited_at, first_name, last_name, user_type, language, depth, user_avatar_url').single();
    if (data) setComments(prev => [...prev, data as SquadComment]);
    setNewComment('');
    setReplyTo(null);
    setSendingComment(false);
  };

  // ── Mark a comment as the accepted solution (post author only) ──────────
  // Matches iOS markAsSolution — toggles is_solution = true and reloads the list.
  const markAsSolution = async (comment: SquadComment) => {
    if (!user?.id || !selectedPost || user.id !== selectedPost.user_id) return;
    await supabase.from('beba_squad_comments')
      .update({ is_solution: true })
      .eq('id', comment.id);
    // Optimistic update — flip the flag locally, then reload from DB to confirm
    setComments(prev => prev.map(c => c.id === comment.id ? { ...c, is_solution: true } : c));
    showToast(t('bebaSquad.markedAsSolutionToast') || 'Marked as solution ✅');
  };

  // ── Edit own comment inline ─────────────────────────────────────────────
  const startEditComment = (comment: SquadComment) => {
    setEditingCommentId(comment.id);
    setEditCommentDraft(comment.content);
    setOpenMenuId(null);
  };
  const saveCommentEdit = async (comment: SquadComment) => {
    const text = editCommentDraft.trim();
    if (!text || !user?.id || user.id !== comment.user_id) return;
    const nowISO = new Date().toISOString();
    await supabase.from('beba_squad_comments')
      .update({ content: text, edited_at: nowISO })
      .eq('id', comment.id);
    setComments(prev => prev.map(c => c.id === comment.id ? { ...c, content: text, edited_at: nowISO } : c));
    setEditingCommentId(null);
    setEditCommentDraft('');
  };
  const cancelCommentEdit = () => { setEditingCommentId(null); setEditCommentDraft(''); };

  // ── Delete own comment (with confirm dialog) ────────────────────────────
  const requestDeleteComment = (commentId: string) => {
    setDeletingCommentId(commentId);
    setOpenMenuId(null);
  };
  const confirmDeleteComment = async () => {
    if (!deletingCommentId || !user?.id) return;
    await supabase.from('beba_squad_comments')
      .delete()
      .eq('id', deletingCommentId)
      .eq('user_id', user.id);
    setComments(prev => prev.filter(c => c.id !== deletingCommentId));
    setDeletingCommentId(null);
  };

  // ── Edit / delete own post ─────────────────────────────────────────────
  const openEditPostSheet = () => {
    if (!selectedPost) return;
    setEditPostTitle(selectedPost.title);
    setEditPostContent(selectedPost.content);
    setShowEditPost(true);
  };
  const saveEditedPost = async () => {
    if (!selectedPost || !user?.id || user.id !== selectedPost.user_id) return;
    if (!editPostTitle.trim() || !editPostContent.trim()) return;
    setSavingEditPost(true);
    const nowISO = new Date().toISOString();
    await supabase.from('beba_squad_posts')
      .update({ title: editPostTitle.trim(), content: editPostContent.trim(), edited_at: nowISO })
      .eq('id', selectedPost.id);
    const updated: SquadPost = {
      ...selectedPost,
      title: editPostTitle.trim(),
      content: editPostContent.trim(),
      edited_at: nowISO,
    };
    setSelectedPost(updated);
    setPosts(prev => prev.map(p => p.id === updated.id ? updated : p));
    setShowEditPost(false);
    setSavingEditPost(false);
    showToast(t('bebaSquad.postUpdated') || 'Post updated ✅');
  };
  const deletePost = async () => {
    if (!selectedPost || !user?.id || user.id !== selectedPost.user_id) return;
    await supabase.from('beba_squad_posts')
      .delete()
      .eq('id', selectedPost.id);
    setPosts(prev => prev.filter(p => p.id !== selectedPost.id));
    setConfirmDeletePost(false);
    setSelectedPost(null);
  };

  // ── Open report sheet for a post or comment ─────────────────────────────
  const openReport = (type: 'post' | 'comment', contentId: string, reportedUid: string) => {
    setReportContentType(type);
    setReportContentId(contentId);
    setReportedUserId(reportedUid);
    setReportReasons(new Set());
    setReportNotes('');
    setReportOpen(true);
    setOpenMenuId(null);
  };
  const submitReport = async () => {
    if (!user?.id || reportReasons.size === 0) return;
    setSubmittingReport(true);
    const sorted = [...reportReasons].sort();
    const primary = sorted[0];
    const allReasons = sorted.join(',');
    const desc = reportNotes ? `${allReasons}\n${reportNotes}` : allReasons;
    await supabase.from('abuse_reports').insert({
      reporter_id: user.id,
      reported_user_id: reportedUserId,
      content_type: reportContentType,
      content_id: reportContentId,
      reason: primary,
      description: desc,
      status: 'pending',
    });
    setReportOpen(false);
    setSubmittingReport(false);
    showToast(t('bebaSquadModeration.reportedToast') || 'Reported. Thank you for keeping the squad safe.');
  };

  // ── Block a user — App Store 1.2 UGC: hide their content from this user ──
  const requestBlock = (uid: string, name: string) => {
    setBlockTarget({ id: uid, name });
    setOpenMenuId(null);
  };
  const confirmBlock = async () => {
    if (!blockTarget || !user?.id) return;
    await supabase.from('blocked_users').insert({
      blocker_id: user.id, blocked_id: blockTarget.id,
    });
    // Also notify moderation queue
    await supabase.from('abuse_reports').insert({
      reporter_id: user.id,
      reported_user_id: blockTarget.id,
      content_type: 'block',
      content_id: 0,
      reason: 'user_blocked',
      description: 'User blocked by another member',
      status: 'pending',
    });
    setBlockTarget(null);
    showToast(t('bebaSquadModeration.blockedToast') || 'User blocked.');
    // Reload to remove blocked content from feed instantly
    if (selectedPost) loadComments(selectedPost.id);
    if (selectedTopic) loadPosts(selectedTopic.id);
  };

  // Group topics by category
  const filteredTopics = categorySearch
    ? topics.filter(t => t.category.toLowerCase().includes(categorySearch.toLowerCase()))
    : topics;
  const grouped: Record<string, SquadTopic[]> = {};
  for (const t of filteredTopics) {
    if (!grouped[t.category]) grouped[t.category] = [];
    grouped[t.category].push(t);
  }

  // ── NON-PREMIUM LOCKED STATE ───────────────────────────────────────────────
  if (!isPremium) {
    return (
      <div className="flex flex-col h-full bg-[#FFF9E6]">
        <div className="px-4 py-3">
          <h1 className="text-base font-bold text-[#4A2C2A]">{t('bebaSquad.title')}</h1>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 pb-8">
          <div className="w-20 h-20 rounded-3xl bg-[#F28C82]/10 flex items-center justify-center">
            <Users size={40} color="#F28C82" />
          </div>
          <div className="text-center space-y-2">
            <h2 className="text-lg font-bold text-[#4A2C2A]">{t('bebaSquad.title')}</h2>
            <p className="text-sm text-[#4A2C2A]/60">{t('bebaSquad.subtitle')}</p>
            <p className="text-xs text-[#4A2C2A]/40 mt-2">{t('bebaSquad.browseOnly')}</p>
          </div>
          <button type="button" onClick={() => router.push('/premium')}
            className="w-full py-4 rounded-full bg-[#F28C82] text-white font-bold text-base active:scale-95 transition-transform shadow-lg">
            {t('common.upgradeToPremium')}
          </button>
        </div>
      </div>
    );
  }

  // ── POST DETAIL VIEW — matches iOS SquadPostDetailView byte-for-byte ─────
  // Layout: post card with author + actions, comments feed with threaded replies +
  // mark-as-solution + edit/delete own + report/block others, sticky comment input.
  if (selectedPost) {
    const isPostAuthor = !!user?.id && user.id === selectedPost.user_id;
    const postAuthorName = [selectedPost.first_name, selectedPost.last_name].filter(Boolean).join(' ') || 'Mama';
    const postEdited = selectedPost.edited_at && selectedPost.edited_at !== selectedPost.created_at;

    return (
      <div className="flex flex-col h-full bg-[#F9F5F0]">
        {/* Back nav */}
        <div className="flex items-center gap-3 px-4 py-3">
          <button
            type="button"
            aria-label={t('bebaSquad.backToPosts')}
            onClick={() => setSelectedPost(null)}
            className="flex items-center gap-1.5 text-[#F28C82] font-semibold text-[13px]"
          >
            <ArrowLeft size={16} strokeWidth={2.4} />
            <span>{t('bebaSquad.postsLabel') || 'Posts'}</span>
          </button>
        </div>

        <div className="flex-1 page-scroll px-4 space-y-3 pb-24">

          {/* ── Post card — author + content + action row (iOS lines 1660-1781) ── */}
          <div className="bg-white rounded-2xl p-4 shadow-[0_2px_6px_rgba(0,0,0,0.05)] space-y-3">
            {/* Disclaimer banner */}
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F28C82]/6">
              <span className="text-[11px] text-[#F28C82]/70">ⓘ</span>
              <p className="text-[10px] text-[#4A2C2A]/55">{t('bebaSquad.disclaimer')}</p>
            </div>

            {/* Author header */}
            <div className="flex items-center gap-3">
              <SquadAvatar
                url={selectedPost.user_avatar_url}
                initial={(selectedPost.first_name || 'M').charAt(0)}
                size={36}
              />
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-[#4A2C2A]">{postAuthorName}</p>
                <p className="text-[10px] font-medium text-[#4A2C2A]/55 truncate">
                  {absoluteTime(selectedPost.created_at)} · {relativeTime(selectedPost.created_at, t)}
                </p>
                {postEdited && (
                  <p className="text-[9px] italic font-medium text-[#4A2C2A]/45">
                    {t('bebaSquad.editedAt', { abs: absoluteTime(selectedPost.edited_at!), rel: relativeTime(selectedPost.edited_at!, t) }) || `edited ${relativeTime(selectedPost.edited_at!, t)}`}
                  </p>
                )}
              </div>
            </div>

            {/* Title + content */}
            <h2 className="text-[18px] font-black text-[#4A2C2A]">{selectedPost.title}</h2>
            <p className="text-[14px] text-[#4A2C2A]/85 leading-relaxed whitespace-pre-wrap">{selectedPost.content}</p>

            {/* Action row */}
            <div className="flex items-center gap-4 pt-1">
              {/* Like */}
              <button
                type="button"
                onClick={() => toggleLike(selectedPost)}
                disabled={isPostAuthor}
                aria-label={t('bebaSquad.likePost')}
                className={`flex items-center gap-1 ${isPostAuthor ? 'opacity-30' : 'active:scale-95'}`}
              >
                <Heart
                  size={15}
                  fill={didLikePost ? '#F28C82' : 'none'}
                  color={didLikePost ? '#F28C82' : 'rgba(74,44,42,0.5)'}
                />
                <span className="text-[11px] text-[#4A2C2A]/55">{selectedPost.like_count || 0}</span>
              </button>
              {/* Dislike */}
              <button
                type="button"
                onClick={() => togglePostDislike(selectedPost)}
                disabled={isPostAuthor}
                aria-label={t('bebaSquad.dislikePost')}
                className={`flex items-center gap-1 ${isPostAuthor ? 'opacity-30' : 'active:scale-95'}`}
              >
                <ThumbsDown
                  size={14}
                  fill={didDislikePost ? '#F28C82' : 'none'}
                  color={didDislikePost ? '#F28C82' : 'rgba(74,44,42,0.5)'}
                />
                <span className="text-[11px] text-[#4A2C2A]/55">{selectedPost.dislike_count || 0}</span>
              </button>
              {/* Comment count */}
              <div className="flex items-center gap-1">
                <MessageCircle size={13} color="rgba(74,44,42,0.4)" />
                <span className="text-[11px] text-[#4A2C2A]/45">{comments.length}</span>
              </div>

              <div className="flex-1" />

              {/* Own post → edit + delete */}
              {isPostAuthor && (
                <>
                  <button
                    type="button"
                    onClick={openEditPostSheet}
                    className="flex items-center gap-1 text-[#4A2C2A]/55 text-[11px] font-medium"
                  >
                    <Pencil size={12} />
                    {t('bebaSquad.edit')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePost(true)}
                    className="flex items-center gap-1 text-[#E74C3C]/75 text-[11px] font-medium"
                  >
                    <Trash2 size={12} />
                    {t('bebaSquad.delete')}
                  </button>
                </>
              )}

              {/* Other's post → report + block */}
              {!isPostAuthor && user?.id && (
                <>
                  <button
                    type="button"
                    onClick={() => openReport('post', selectedPost.id, selectedPost.user_id)}
                    className="flex items-center gap-1 text-[#D97706]/75 text-[11px] font-medium"
                  >
                    <Flag size={12} />
                    {t('bebaSquad.reportLabel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => requestBlock(selectedPost.user_id, postAuthorName)}
                    className="flex items-center gap-1 text-[#E74C3C]/75 text-[11px] font-medium"
                  >
                    <UserX size={12} />
                    {t('bebaSquad.blockLabel')}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* ── Comments header ─────────────────────────────────────────── */}
          {loadingComments ? (
            <div className="flex justify-center py-8">
              <div className="w-6 h-6 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
            </div>
          ) : (
            <>
              <p className="text-[11px] font-bold text-[#4A2C2A]/55 tracking-[0.5px] mt-3">
                💬 {comments.length} {t('bebaSquad.comments')}
              </p>

              {/* Comments — threaded; depth 1 indented + connector line, solutions get a green chip */}
              <div className="space-y-0">
                {comments.map(comment => (
                  <CommentRow
                    key={comment.id}
                    comment={comment}
                    isPostAuthor={isPostAuthor}
                    currentUserId={user?.id ?? null}
                    isLiked={likedCommentIds.has(comment.id)}
                    isDisliked={dislikedCommentIds.has(comment.id)}
                    likeCount={commentLikeCounts[comment.id] || 0}
                    dislikeCount={commentDislikeCounts[comment.id] || 0}
                    editingId={editingCommentId}
                    editDraft={editCommentDraft}
                    onEditDraftChange={setEditCommentDraft}
                    onLike={() => toggleCommentLike(comment.id)}
                    onDislike={() => toggleCommentDislike(comment.id)}
                    onReply={() => setReplyTo({
                      id: comment.id,
                      authorName: [comment.first_name, comment.last_name].filter(Boolean).join(' ') || 'Mama',
                    })}
                    onMarkSolution={() => markAsSolution(comment)}
                    onStartEdit={() => startEditComment(comment)}
                    onSaveEdit={() => saveCommentEdit(comment)}
                    onCancelEdit={cancelCommentEdit}
                    onRequestDelete={() => requestDeleteComment(comment.id)}
                    onReport={() => openReport('comment', comment.id, comment.user_id)}
                    onBlock={() => requestBlock(comment.user_id, [comment.first_name, comment.last_name].filter(Boolean).join(' ') || 'Mama')}
                    menuOpen={openMenuId === comment.id}
                    onToggleMenu={() => setOpenMenuId(openMenuId === comment.id ? null : comment.id)}
                    t={t}
                  />
                ))}
              </div>
            </>
          )}
          <div className="h-2" />
        </div>

        {/* ── Sticky comment input bar (with reply context banner) ────── */}
        {isRegistered && (
          <div className="absolute bottom-0 left-0 right-0 bg-white border-t border-[#F5E5DD] bottom-action-bar">
            {replyTo && (
              <div className="flex items-center gap-2 px-4 pt-2 pb-1">
                <CornerDownRight size={11} color="#F28C82" />
                <p className="flex-1 text-[11px] text-[#4A2C2A]/70">
                  {t('bebaSquad.replyingTo')} {replyTo.authorName}
                </p>
                <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                  <X size={11} color="rgba(74,44,42,0.5)" />
                </button>
              </div>
            )}
            <div className="px-4 py-3 flex gap-3 items-end">
              <textarea
                value={newComment}
                onChange={e => setNewComment(e.target.value)}
                rows={1}
                placeholder={replyTo ? t('bebaSquad.writeReply') : t('bebaSquad.addComment')}
                aria-label={t('bebaSquad.addCommentAria')}
                className="flex-1 text-sm text-[#4A2C2A] bg-[#F5E5DD]/50 rounded-2xl px-4 py-2 outline-none placeholder:text-[#4A2C2A]/30 resize-none"
              />
              <button
                type="button"
                onClick={sendComment}
                disabled={!newComment.trim() || sendingComment}
                aria-label={t('bebaSquad.sendComment')}
                className="w-10 h-10 rounded-full bg-[#F28C82] flex items-center justify-center disabled:opacity-30 active:scale-95"
              >
                <Send size={16} color="white" />
              </button>
            </div>
          </div>
        )}

        {/* ── Toast ──────────────────────────────────────────────────── */}
        {toast && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] bg-[#4A2C2A]/85 text-white text-[12px] font-semibold px-4 py-2 rounded-full">
            {toast}
          </div>
        )}

        {/* ── Edit post sheet ────────────────────────────────────────── */}
        {showEditPost && (
          <div className="fixed inset-0 z-[60] modal-overlay flex items-end justify-center" onClick={() => setShowEditPost(false)}>
            <div
              className="bg-[#F9F5F0] w-full sm:max-w-[520px] rounded-t-3xl flex flex-col"
              // eslint-disable-next-line react/forbid-dom-props -- viewport sizing
              style={{ maxHeight: '90dvh' }}
              onClick={e => e.stopPropagation()}
            >
              <div className="bg-white px-4 py-3 border-b border-[#F5E5DD] flex items-center gap-2">
                <button type="button" onClick={() => setShowEditPost(false)} className="text-[13px] font-semibold text-[#F28C82]">
                  {t('common.cancel')}
                </button>
                <p className="flex-1 text-center text-[14px] font-bold text-[#4A2C2A]">{t('bebaSquad.editPostTitle')}</p>
                <button
                  type="button"
                  onClick={saveEditedPost}
                  disabled={!editPostTitle.trim() || !editPostContent.trim() || savingEditPost}
                  className="text-[13px] font-bold text-[#F28C82] disabled:opacity-50"
                >
                  {savingEditPost ? '…' : t('profile.saveChanges')}
                </button>
              </div>
              <div
                className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
                // eslint-disable-next-line react/forbid-dom-props -- iOS momentum scroll
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <div>
                  <label className="text-[11px] font-semibold text-[#4A2C2A]/55 block mb-1">
                    {t('bebaSquad.postTitle')}
                  </label>
                  <input
                    type="text"
                    value={editPostTitle}
                    onChange={e => setEditPostTitle(e.target.value)}
                    aria-label={t('bebaSquad.postTitle')}
                    placeholder={t('bebaSquad.postTitle')}
                    className="w-full bg-white border-[1.5px] border-[#F5E5DD] rounded-xl px-3 py-2.5 text-[14px] text-[#4A2C2A] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#4A2C2A]/55 block mb-1">
                    {t('bebaSquad.contentLabel')}
                  </label>
                  <textarea
                    value={editPostContent}
                    onChange={e => setEditPostContent(e.target.value)}
                    rows={6}
                    aria-label={t('bebaSquad.contentLabel')}
                    placeholder={t('bebaSquad.contentLabel')}
                    className="w-full bg-white border-[1.5px] border-[#F5E5DD] rounded-xl px-3 py-2.5 text-[14px] text-[#4A2C2A] outline-none resize-none"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Confirm delete post ───────────────────────────────────── */}
        {confirmDeletePost && (
          <ConfirmDialog
            title={t('bebaSquad.deletePostTitle')}
            message={t('bebaSquad.cannotBeUndone')}
            confirmLabel={t('bebaSquad.delete')}
            destructive
            onConfirm={deletePost}
            onCancel={() => setConfirmDeletePost(false)}
            cancelLabel={t('common.cancel')}
          />
        )}

        {/* ── Confirm delete comment ─────────────────────────────────── */}
        {deletingCommentId && (
          <ConfirmDialog
            title={t('bebaSquad.deleteCommentTitle')}
            message={t('bebaSquad.cannotBeUndone')}
            confirmLabel={t('bebaSquad.delete')}
            destructive
            onConfirm={confirmDeleteComment}
            onCancel={() => setDeletingCommentId(null)}
            cancelLabel={t('common.cancel')}
          />
        )}

        {/* ── Confirm block user ─────────────────────────────────────── */}
        {blockTarget && (
          <ConfirmDialog
            title={(t('bebaSquad.blockUserTitle') || 'Block {name}').replace('{name}', blockTarget.name)}
            message={t('bebaSquad.blockUserDesc')}
            confirmLabel={t('bebaSquad.blockLabel')}
            destructive
            onConfirm={confirmBlock}
            onCancel={() => setBlockTarget(null)}
            cancelLabel={t('common.cancel')}
          />
        )}

        {/* ── Report sheet ───────────────────────────────────────────── */}
        {reportOpen && (
          <ReportSheet
            contentType={reportContentType}
            reasons={reportReasons}
            setReasons={setReportReasons}
            notes={reportNotes}
            setNotes={setReportNotes}
            submitting={submittingReport}
            onSubmit={submitReport}
            onClose={() => setReportOpen(false)}
            t={t}
          />
        )}
      </div>
    );
  }

  // ── POSTS LIST VIEW ────────────────────────────────────────────────────────
  if (selectedTopic) {
    return (
      <div className="flex flex-col h-full bg-[#FFF9E6]">
        <div className="flex items-center gap-3 px-4 py-3">
          <button type="button" aria-label={t('bebaSquad.backToTopics')} onClick={() => setSelectedTopic(null)}
            className="p-1">
            <ArrowLeft size={22} color="#4A2C2A" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-bold text-[#4A2C2A] truncate">
              {categoryEmoji(selectedTopic.category)} {selectedTopic.category}
            </h1>
          </div>
          {isRegistered && (
            <button type="button" onClick={() => setShowCreatePost(true)}
              aria-label={t('bebaSquad.createNewPost')}
              className="p-1">
              <Plus size={22} color="#F28C82" />
            </button>
          )}
        </div>

        <div className="flex-1 page-scroll px-4 space-y-3 pb-4">
          {loadingPosts ? (
            <div className="flex justify-center py-16">
              <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
            </div>
          ) : posts.length === 0 ? (
            <div className="flex flex-col items-center py-16 gap-3">
              <MessageCircle size={40} color="#4A2C2A" opacity={0.2} />
              <p className="text-sm text-[#4A2C2A]/40">{t('bebaSquad.noPostsYet')}</p>
              {isRegistered && (
                <button type="button" onClick={() => setShowCreatePost(true)}
                  className="px-4 py-2 rounded-full bg-[#F28C82] text-white text-xs font-semibold">
                  {t('bebaSquad.startConversation')}
                </button>
              )}
            </div>
          ) : (
            posts.map(post => {
              const authorName = [post.first_name, post.last_name].filter(Boolean).join(' ') || 'Mama';
              const edited = post.edited_at && post.edited_at !== post.created_at;
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setSelectedPost(post)}
                  className="w-full bg-white rounded-2xl p-4 shadow-[0_2px_6px_rgba(0,0,0,0.05)] text-left active:scale-[0.98] transition-transform"
                >
                  {post.is_pinned && (
                    <div className="flex items-center gap-1 mb-2">
                      <span className="text-[10px] font-bold text-[#F28C82]">📌 {t('bebaSquad.pinned')}</span>
                    </div>
                  )}
                  <p className="text-[14px] font-bold text-[#4A2C2A] line-clamp-2">{post.title}</p>
                  <p className="text-[12px] text-[#4A2C2A]/60 mt-1 line-clamp-3">{post.content}</p>

                  {/* Author row — avatar + name + timestamps (matches iOS) */}
                  <div className="flex items-center gap-2 mt-3">
                    <SquadAvatar
                      url={post.user_avatar_url}
                      initial={(post.first_name || 'M').charAt(0)}
                      size={22}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] font-medium text-[#4A2C2A]/60 truncate">{authorName}</p>
                      <p className="text-[9px] font-medium text-[#4A2C2A]/45 truncate">
                        {absoluteTime(post.created_at)} · {relativeTime(post.created_at, t)}
                      </p>
                      {edited && (
                        <p className="text-[9px] italic text-[#4A2C2A]/40">
                          {t('bebaSquad.editedAt', { abs: absoluteTime(post.edited_at!), rel: relativeTime(post.edited_at!, t) }) || `edited ${relativeTime(post.edited_at!, t)}`}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Action row */}
                  <div className="flex items-center gap-3 mt-3 pt-2 border-t border-[#F5E5DD]">
                    <div className="flex items-center gap-1">
                      <Heart size={12} color="#F28C82" fill={likedIds.has(post.id) ? '#F28C82' : 'none'} />
                      <span className="text-[11px] text-[#4A2C2A]/45">{post.like_count || 0}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <ThumbsDown size={11} color="rgba(74,44,42,0.4)" />
                      <span className="text-[11px] text-[#4A2C2A]/45">{post.dislike_count || 0}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <MessageCircle size={12} color="rgba(74,44,42,0.4)" />
                      <span className="text-[11px] text-[#4A2C2A]/45">{post.comment_count || 0}</span>
                    </div>
                    <div className="flex-1" />
                    {user?.id && user.id !== post.user_id && (
                      <Flag size={10} color="rgba(217,119,6,0.5)" />
                    )}
                  </div>
                </button>
              );
            })
          )}
          <div className="h-2" />
        </div>

        {/* Create post modal */}
        {showCreatePost && (
          <div className="fixed inset-0 z-50 flex items-end modal-overlay">
            <div className="w-full bg-white rounded-t-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#4A2C2A]">{t('bebaSquad.newPostTitle')}</h3>
                <button type="button" aria-label={t('bebaSquad.closeModal')} onClick={() => setShowCreatePost(false)}>
                  <X size={20} color="#4A2C2A" opacity={0.5} />
                </button>
              </div>
              <div className="bg-[#F5E5DD]/50 rounded-2xl px-4 py-3">
                <label className="text-xs text-[#4A2C2A]/50 font-medium">{t('bebaSquad.title2')}</label>
                <input type="text" value={newPostTitle} onChange={e => setNewPostTitle(e.target.value)}
                  placeholder={t('bebaSquad.postTitlePlaceholder')}
                  aria-label={t('bebaSquad.postTitleAria')}
                  className="w-full mt-1 text-sm text-[#4A2C2A] bg-transparent outline-none placeholder:text-[#4A2C2A]/30" />
              </div>
              <div className="bg-[#F5E5DD]/50 rounded-2xl px-4 py-3">
                <label className="text-xs text-[#4A2C2A]/50 font-medium">{t('bebaSquad.contentLabel')}</label>
                <textarea value={newPostContent} onChange={e => setNewPostContent(e.target.value)}
                  placeholder={t('bebaSquad.postContentPlaceholder')}
                  aria-label={t('bebaSquad.postContentAria')}
                  rows={4}
                  className="w-full mt-1 text-sm text-[#4A2C2A] bg-transparent outline-none placeholder:text-[#4A2C2A]/30 resize-none" />
              </div>
              <button type="button" onClick={createPost}
                disabled={!newPostTitle.trim() || !newPostContent.trim() || savingPost}
                className="w-full py-4 rounded-full bg-[#F28C82] text-white font-semibold text-sm active:scale-95 transition-transform disabled:opacity-50">
                {savingPost ? t('bebaSquad.posting') : t('bebaSquad.postReply')}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── TOPICS ROOT VIEW ─────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-full bg-[#FFF9E6]">
      {/* ── Header — emoji + title + subtitle on left, Top Contributors pill on right (iOS) ── */}
      <div className="flex items-start justify-between px-4 pt-3 pb-2">
        <div className="flex items-start gap-2 flex-1 min-w-0">
          <span className="text-[24px] leading-none mt-0.5">👯</span>
          <div className="flex-1 min-w-0">
            <h1 className="text-[22px] font-bold text-[#4A2C2A] leading-tight">{t('dashboard.bebaSquad')}</h1>
            <p className="text-[12px] text-[#4A2C2A]/55 leading-snug">{t('bebaSquad.title')}</p>
          </div>
        </div>
        {/* Top Contributors coral pill — matches iOS coral trophy CTA */}
        <button
          type="button"
          onClick={() => setShowContributors(true)}
          aria-label={t('bebaSquad.leaderboardAria')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F28C82]/12 text-[#F28C82] text-[12px] font-semibold active:scale-95"
        >
          <Trophy size={14} color="#F28C82" strokeWidth={2.2} />
          <span>{t('bebaSquad.topContributors')}</span>
        </button>
      </div>

      {/* Browse-only banner for non-registered */}
      {!isRegistered && (
        <div className="mx-4 mb-2 bg-[#F28C82]/10 border border-[#F28C82]/20 rounded-2xl px-4 py-3">
          <p className="text-xs text-[#4A2C2A]/70">{t('bebaSquad.browseOnly')}</p>
        </div>
      )}

      {/* Filter tabs — iOS labels: All Topics / Built In / Member Topics */}
      <div className="flex gap-2 px-4 mb-3">
        {(['all', 'app', 'custom'] as SquadFilter[]).map(f => (
          <button key={f} type="button" onClick={() => setFilter(f)}
            className={`flex-1 py-2 rounded-full text-[12px] font-semibold transition-colors ${
              filter === f ? 'bg-[#F28C82] text-white' : 'bg-white text-[#4A2C2A]/70 shadow-[0_2px_4px_rgba(0,0,0,0.05)]'
            }`}>
            {f === 'all' ? t('bebaSquad.allTopics') : f === 'app' ? t('bebaSquad.appTopics') : t('bebaSquad.memberTopics')}
          </button>
        ))}
      </div>

      {/* Setup new Topic CTA — coral outlined card (iOS top-of-list pattern, shown for registered members only) */}
      {isRegistered && (
        <button
          type="button"
          onClick={() => setShowCreateTopic(true)}
          className="mx-4 mb-3 flex items-center gap-2 justify-center px-4 py-3 rounded-2xl bg-[#F28C82]/8 border-[1.5px] border-[#F28C82]/30 border-dashed text-[#F28C82] text-[14px] font-semibold active:scale-[0.98] transition-transform"
        >
          <Plus size={16} color="#F28C82" strokeWidth={2.5} />
          <span>{t('bebaSquad.createTopic')}</span>
        </button>
      )}

      {/* Topics list */}
      <div className="flex-1 page-scroll px-4 space-y-2 pb-4">
        {loadingTopics ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
          </div>
        ) : (
          Object.entries(grouped).map(([cat, catTopics]) => {
            const isOpen = expandedCats.has(cat);
            return (
              <div key={cat} className="space-y-2">
                {/* Collapsible category header — emoji + name + count badge + chevron */}
                <button
                  type="button"
                  onClick={() => toggleCat(cat)}
                  className="w-full flex items-center gap-2 py-2 active:opacity-70"
                >
                  <span className="text-[14px]">{categoryEmoji(cat)}</span>
                  <span className="flex-1 text-left text-[14px] font-semibold text-[#4A2C2A]/70">{cat}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#F28C82]/10 text-[11px] font-bold text-[#F28C82]">
                    {catTopics.length}
                  </span>
                  <ChevronDownSmall isOpen={isOpen} />
                </button>
                {/* Topic cards — only shown when section expanded */}
                {isOpen && catTopics.map(topic => (
                  <button key={topic.id} type="button"
                    onClick={() => setSelectedTopic(topic)}
                    className="w-full flex items-start gap-3 bg-white rounded-2xl px-4 py-3 shadow-[0_2px_6px_rgba(0,0,0,0.05)] active:scale-[0.98] transition-transform text-left">
                    <div className="flex-1 min-w-0">
                      {/* Title is `topic` (the actual topic title), NOT `category` (the grouping bucket). */}
                      <p className="text-[15px] font-bold text-[#4A2C2A]">{topic.topic || topic.category}</p>
                      {topic.description && (
                        <p className="text-[12px] text-[#4A2C2A]/55 mt-1 leading-snug line-clamp-2">{topic.description}</p>
                      )}
                      <div className="flex items-center gap-3 mt-2">
                        <span className="text-[11px] text-[#F28C82] font-semibold">📝 {topic.post_count || 0}</span>
                        <span className="text-[11px] text-[#4A2C2A]/40 ml-auto">{relativeAge(topic, t)}</span>
                        <ChevronRight size={14} color="#4A2C2A" className="opacity-30" />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            );
          })
        )}
        <div className="h-2" />
      </div>

      {/* Create topic modal */}
      {showCreateTopic && (
        <div className="fixed inset-0 z-50 flex items-end modal-overlay">
          <div className="w-full bg-white rounded-t-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#4A2C2A]">{t('bebaSquad.createTopic')}</h3>
              <button type="button" aria-label={t('bebaSquad.closeModal')} onClick={() => setShowCreateTopic(false)}>
                <X size={20} color="#4A2C2A" opacity={0.5} />
              </button>
            </div>
            <div className="bg-[#F5E5DD]/50 rounded-2xl px-4 py-3">
              <label className="text-xs text-[#4A2C2A]/50 font-medium">{t('bebaSquad.topicName')}</label>
              <input type="text" value={newTopicCategory} onChange={e => setNewTopicCategory(e.target.value)}
                placeholder={t('bebaSquad.topicNamePlaceholderExample')}
                aria-label={t('bebaSquad.newTopicAria')}
                className="w-full mt-1 text-sm text-[#4A2C2A] bg-transparent outline-none placeholder:text-[#4A2C2A]/30" />
            </div>
            <button type="button" onClick={createTopic}
              disabled={!newTopicCategory.trim() || savingTopic}
              className="w-full py-4 rounded-full bg-[#F28C82] text-white font-semibold text-sm active:scale-95 transition-transform disabled:opacity-50">
              {savingTopic ? t('common.loading') : t('bebaSquad.createTopic')}
            </button>
          </div>
        </div>
      )}

      {/* ── Top Contributors Podium Sheet — matches iOS TopContributorsSheet ── */}
      {showContributors && (
        <TopContributorsSheet
          contributors={contributors}
          loading={loadingContributors}
          onClose={() => setShowContributors(false)}
          t={t}
        />
      )}
    </div>
  );
}

// ── Absolute time formatter (matches iOS absoluteTime) ──────────────────
// Format: "DD MMM YYYY · H:mm AM/PM" in the user's local timezone.
function absoluteTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = d.getDate();
  const mm = months[d.getMonth()];
  const yy = d.getFullYear();
  let h = d.getHours();
  const min = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12; else if (h > 12) h -= 12;
  return `${dd} ${mm} ${yy} · ${h}:${min} ${ampm}`;
}

// ── Squad avatar (URL → image, otherwise initial bubble) ────────────────
function SquadAvatar({ url, initial, size, tint }: { url?: string | null; initial: string; size: number; tint?: string }) {
  if (url && url.length > 0) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={initial}
        width={size}
        height={size}
        className="rounded-full object-cover flex-shrink-0"
        // eslint-disable-next-line react/forbid-dom-props -- dynamic size
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className="rounded-full flex items-center justify-center font-semibold text-white flex-shrink-0"
      // eslint-disable-next-line react/forbid-dom-props -- dynamic size + tint
      style={{ width: size, height: size, fontSize: size * 0.4, backgroundColor: tint || '#F28C82' }}
    >
      {initial}
    </div>
  );
}

// ── CommentRow — full iOS commentCard parity ─────────────────────────────
// Threaded reply indentation (depth 1 = indented + connector line), solution chip,
// inline edit, action row (like/dislike/reply/mark-solution), overflow menu (edit/delete
// for own, report/block for others').
interface CommentRowProps {
  comment: SquadComment;
  isPostAuthor: boolean;            // true if the current user authored the post (controls mark-solution visibility)
  currentUserId: string | null;
  isLiked: boolean;
  isDisliked: boolean;
  likeCount: number;
  dislikeCount: number;
  editingId: string | null;
  editDraft: string;
  onEditDraftChange: (s: string) => void;
  onLike: () => void;
  onDislike: () => void;
  onReply: () => void;
  onMarkSolution: () => void;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onRequestDelete: () => void;
  onReport: () => void;
  onBlock: () => void;
  menuOpen: boolean;
  onToggleMenu: () => void;
  t: (k: string, vars?: Record<string, string>) => string;
}
function CommentRow(p: CommentRowProps) {
  const c = p.comment;
  const depth = Math.min(c.depth ?? 0, 2);
  const isReply = depth > 0;
  const isSolution = !!c.is_solution;
  const isMine = !!p.currentUserId && p.currentUserId === c.user_id;
  const authorName = [c.first_name, c.last_name].filter(Boolean).join(' ') || 'Mama';

  const accentColor = isSolution ? '#10B981' : isReply ? '#8B5CF6' : '#F28C82';
  const editing = p.editingId === c.id;

  return (
    <div
      className="flex items-start gap-2 py-2"
      // eslint-disable-next-line react/forbid-dom-props -- thread depth indent
      style={{ paddingLeft: depth * 28 }}
    >
      {/* Thread connector line for replies */}
      {isReply && (
        <div
          className="w-0.5 self-stretch bg-[#4A2C2A]/8 flex-shrink-0"
          // eslint-disable-next-line react/forbid-dom-props -- depth-based gap
          style={{ marginLeft: Math.min(depth, 2) * 14 }}
        />
      )}

      {/* Avatar */}
      <SquadAvatar url={c.user_avatar_url} initial={(c.first_name || 'M').charAt(0)} size={36} tint={accentColor} />

      {/* Content stack */}
      <div className="flex-1 min-w-0">
        {/* Header line — name · time · solution chip · edited */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[13px] font-semibold text-[#4A2C2A]">{authorName}</span>
          <span className="text-[#4A2C2A]/35">·</span>
          <span className="text-[11px] text-[#4A2C2A]/50">{relativeTimeShort(c.created_at, p.t)}</span>
          {isSolution && (
            <span className="text-[9px] font-bold text-[#10B981] px-1.5 py-0.5 rounded-full bg-[#10B981]/12">
              ✅ {p.t('bebaSquad.solution') || 'Solution'}
            </span>
          )}
          {c.edited_at && c.edited_at !== c.created_at && (
            <span className="text-[10px] italic text-[#4A2C2A]/40">· {p.t('bebaSquad.editedShort') || 'edited'}</span>
          )}
        </div>

        {/* Body or edit field */}
        {editing ? (
          <div className="flex items-start gap-2 mt-1">
            <textarea
              value={p.editDraft}
              onChange={e => p.onEditDraftChange(e.target.value)}
              rows={3}
              aria-label={p.t('bebaSquad.editComment')}
              className="flex-1 bg-[#F5E5DD]/35 border-[1.5px] border-[#F28C82]/40 rounded-lg px-2 py-1.5 text-[13px] text-[#4A2C2A] outline-none resize-none"
            />
            <div className="flex flex-col gap-1">
              <button type="button" onClick={p.onSaveEdit} aria-label={p.t('common.save')}>
                <CheckCircle size={20} color={accentColor} />
              </button>
              <button type="button" onClick={p.onCancelEdit} aria-label={p.t('common.cancel')}>
                <X size={20} color="rgba(74,44,42,0.4)" />
              </button>
            </div>
          </div>
        ) : (
          <p className="text-[14px] text-[#4A2C2A]/90 leading-relaxed whitespace-pre-wrap mt-0.5">{c.content}</p>
        )}

        {/* Action row (hidden while editing) */}
        {!editing && (
          <div className="flex items-center gap-3.5 pt-1.5">
            {/* Like */}
            <button
              type="button"
              onClick={p.onLike}
              disabled={isMine}
              aria-label={p.t('bebaSquad.likeComment')}
              className={`flex items-center gap-1 ${isMine ? 'opacity-35' : 'active:scale-95'}`}
            >
              <Heart
                size={13}
                fill={p.isLiked ? '#F28C82' : 'none'}
                color={p.isLiked ? '#F28C82' : 'rgba(74,44,42,0.5)'}
              />
              {p.likeCount > 0 && (
                <span className="text-[11px] font-medium text-[#4A2C2A]/55">{p.likeCount}</span>
              )}
            </button>
            {/* Dislike */}
            <button
              type="button"
              onClick={p.onDislike}
              disabled={isMine}
              aria-label={p.t('bebaSquad.dislikeComment')}
              className={`flex items-center gap-1 ${isMine ? 'opacity-35' : 'active:scale-95'}`}
            >
              <ThumbsDown
                size={13}
                fill={p.isDisliked ? '#F28C82' : 'none'}
                color={p.isDisliked ? '#F28C82' : 'rgba(74,44,42,0.5)'}
              />
              {p.dislikeCount > 0 && (
                <span className="text-[11px] font-medium text-[#4A2C2A]/55">{p.dislikeCount}</span>
              )}
            </button>
            {/* Reply */}
            {p.currentUserId && (
              <button
                type="button"
                onClick={p.onReply}
                className="text-[11px] font-semibold text-[#4A2C2A]/55"
              >
                {p.t('bebaSquad.reply')}
              </button>
            )}
            {/* Mark solution (post author only, on non-solutions) */}
            {p.isPostAuthor && !isSolution && (
              <button
                type="button"
                onClick={p.onMarkSolution}
                className="flex items-center gap-1 text-[10px] font-semibold text-[#10B981]"
              >
                <CheckCircle size={10} />
                {p.t('bebaSquad.markSolution')}
              </button>
            )}

            <div className="flex-1" />

            {/* Overflow menu */}
            {p.currentUserId && (
              <div className="relative">
                <button
                  type="button"
                  onClick={p.onToggleMenu}
                  aria-label="More"
                  className="w-6 h-6 flex items-center justify-center"
                >
                  <MoreHorizontal size={14} color="rgba(74,44,42,0.45)" />
                </button>
                {p.menuOpen && (
                  <div className="absolute right-0 top-7 z-30 bg-white rounded-xl shadow-[0_4px_12px_rgba(0,0,0,0.15)] border border-[#F5E5DD] min-w-[140px] overflow-hidden">
                    {isMine ? (
                      <>
                        <button
                          type="button"
                          onClick={p.onStartEdit}
                          className="w-full flex items-center gap-2 px-3 py-2 text-[12px] text-[#4A2C2A] active:bg-[#F5E5DD]/40"
                        >
                          <Pencil size={12} />
                          {p.t('bebaSquad.edit')}
                        </button>
                        <button
                          type="button"
                          onClick={p.onRequestDelete}
                          className="w-full flex items-center gap-2 px-3 py-2 text-[12px] text-[#E74C3C] active:bg-[#F5E5DD]/40 border-t border-[#F5E5DD]"
                        >
                          <Trash2 size={12} />
                          {p.t('bebaSquad.delete')}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={p.onReport}
                          className="w-full flex items-center gap-2 px-3 py-2 text-[12px] text-[#4A2C2A] active:bg-[#F5E5DD]/40"
                        >
                          <Flag size={12} />
                          {p.t('bebaSquad.reportLabel')}
                        </button>
                        <button
                          type="button"
                          onClick={p.onBlock}
                          className="w-full flex items-center gap-2 px-3 py-2 text-[12px] text-[#E74C3C] active:bg-[#F5E5DD]/40 border-t border-[#F5E5DD]"
                        >
                          <UserX size={12} />
                          {p.t('bebaSquad.blockUser') || p.t('bebaSquad.blockLabel')}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Tiny helper — reuses the page's relativeTime via t()
function relativeTimeShort(iso: string, t: (k: string, vars?: Record<string, string>) => string): string {
  return relativeTime(iso, t);
}

// ── Confirm dialog (used for delete post/comment + block user) ──────────
interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}
function ConfirmDialog({ title, message, confirmLabel, cancelLabel, destructive, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <div className="fixed inset-0 z-[70] modal-overlay flex items-center justify-center px-6" onClick={onCancel}>
      <div
        className="bg-white rounded-3xl p-5 w-full max-w-xs space-y-3"
        onClick={e => e.stopPropagation()}
      >
        <p className="text-[14px] font-bold text-[#4A2C2A]">{title}</p>
        <p className="text-[12px] text-[#4A2C2A]/65">{message}</p>
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-full border border-[#4A2C2A]/20 text-[#4A2C2A] text-[13px] font-semibold active:opacity-70"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 py-2.5 rounded-full text-white text-[13px] font-bold active:scale-95 ${
              destructive ? 'bg-red-500' : 'bg-[#F28C82]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Report sheet — 6 reasons + notes (matches iOS reportSheet) ───────────
interface ReportSheetProps {
  contentType: 'post' | 'comment';
  reasons: Set<string>;
  setReasons: (s: Set<string>) => void;
  notes: string;
  setNotes: (s: string) => void;
  submitting: boolean;
  onSubmit: () => void;
  onClose: () => void;
  t: (k: string, vars?: Record<string, string>) => string;
}
function ReportSheet({ contentType, reasons, setReasons, notes, setNotes, submitting, onSubmit, onClose, t }: ReportSheetProps) {
  const REASONS: { id: string; key: string }[] = [
    { id: 'spam',           key: 'bebaSquad.reasonSpam' },
    { id: 'harassment',     key: 'bebaSquad.reasonHarassment' },
    { id: 'hate_speech',    key: 'bebaSquad.reasonHateSpeech' },
    { id: 'misinformation', key: 'bebaSquad.reasonMisinformation' },
    { id: 'inappropriate',  key: 'bebaSquad.reasonInappropriate' },
    { id: 'other',          key: 'bebaSquad.reasonOther' },
  ];
  function toggle(id: string) {
    const n = new Set(reasons);
    if (n.has(id)) n.delete(id); else n.add(id);
    setReasons(n);
  }
  return (
    <div className="fixed inset-0 z-[60] modal-overlay flex items-end justify-center" onClick={onClose}>
      <div
        className="bg-[#F9F5F0] w-full sm:max-w-[520px] rounded-t-3xl flex flex-col"
        // eslint-disable-next-line react/forbid-dom-props -- viewport sizing
        style={{ maxHeight: '92dvh' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="bg-white px-4 py-3 border-b border-[#F5E5DD] flex items-center gap-2 flex-shrink-0">
          <button type="button" onClick={onClose} className="text-[13px] font-semibold text-[#F28C82]">
            {t('common.cancel')}
          </button>
          <p className="flex-1 text-center text-[14px] font-bold text-[#4A2C2A]">
            {t('bebaSquad.reportLabel')}
          </p>
          <span className="w-12" />
        </div>

        <div
          className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
          // eslint-disable-next-line react/forbid-dom-props -- iOS momentum scroll
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <p className="text-[14px] font-semibold text-[#4A2C2A]">
            {(t('bebaSquad.whyReportType') || 'Why are you reporting this {type}?').replace('{type}', contentType)}
          </p>
          <p className="text-[11px] text-[#4A2C2A]/50">{t('bebaSquad.selectAllApply')}</p>

          <div className="space-y-2">
            {REASONS.map(r => {
              const checked = reasons.has(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => toggle(r.id)}
                  className="w-full flex items-center gap-3 bg-white rounded-2xl px-3 py-3 active:opacity-80"
                >
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center border-2 ${
                      checked ? 'bg-[#F28C82] border-[#F28C82]' : 'border-[#4A2C2A]/30'
                    }`}
                  >
                    {checked && <span className="text-white text-xs">✓</span>}
                  </span>
                  <span className="text-[14px] text-[#4A2C2A]">{t(r.key)}</span>
                </button>
              );
            })}
          </div>

          <div>
            <label className="text-[11px] font-semibold text-[#4A2C2A]/55 block mb-1">
              {t('bebaSquad.additionalDetailsOptional')}
            </label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={3}
              aria-label={t('bebaSquad.additionalDetailsOptional')}
              placeholder={t('bebaSquad.additionalDetailsOptional')}
              className="w-full bg-white border-[1.5px] border-[#F5E5DD] rounded-xl px-3 py-2.5 text-[14px] text-[#4A2C2A] outline-none resize-none"
            />
          </div>

          <button
            type="button"
            onClick={onSubmit}
            disabled={reasons.size === 0 || submitting}
            className="w-full py-3.5 rounded-full bg-[#F28C82] text-white text-[14px] font-bold active:scale-95 disabled:opacity-50"
          >
            {submitting ? '…' : t('bebaSquad.submitReport')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Top Contributors podium sheet ──────────────────────────────────────────
// 3-position podium for top 3 (gold/silver/bronze), then a list of ranks 4-20.
// Shown as a bottom sheet on mobile, centered modal on tablets.
interface ContribProps {
  contributors: TopContributor[];
  loading: boolean;
  onClose: () => void;
  t: (k: string) => string;
}
function TopContributorsSheet({ contributors, loading, onClose, t }: ContribProps) {
  const top3 = contributors.slice(0, 3);
  const rest = contributors.slice(3);

  function name(c: TopContributor): string {
    return [c.first_name, c.last_name].filter(Boolean).join(' ') || 'Anonymous';
  }

  // Podium layout: position 2 (left), 1 (center, tallest), 3 (right)
  const podium = [
    top3[1] ? { rank: 2, contributor: top3[1], medal: '🥈', heightCls: 'h-20', color: '#C0C0C0' } : null,
    top3[0] ? { rank: 1, contributor: top3[0], medal: '🥇', heightCls: 'h-28', color: '#F5A623' } : null,
    top3[2] ? { rank: 3, contributor: top3[2], medal: '🥉', heightCls: 'h-16', color: '#CD7F32' } : null,
  ];

  return (
    <div
      className="fixed inset-0 z-50 modal-overlay flex items-center justify-center"
      onClick={onClose}
    >
      {/* Width forced via inline style — iOS Safari WebView collapses flex children
          with `w-full` when its content is intrinsically narrow. */}
      <div
        className="bg-white rounded-3xl max-h-[85vh] overflow-y-auto shadow-[0_20px_50px_rgba(0,0,0,0.3)]"
        onClick={e => e.stopPropagation()}
        // eslint-disable-next-line react/forbid-dom-props -- viewport-driven width
        style={{ width: 'min(92vw, 420px)' }}
      >
        {/* Header */}
        <div className="sticky top-0 bg-white px-5 py-4 border-b border-[#F5E5DD] flex items-center justify-between">
          <h3 className="text-base font-bold text-[#4A2C2A]">
            🏆 {t('bebaSquad.topContributors')}
          </h3>
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="p-1 active:opacity-60">
            <X size={18} color="#4A2C2A" />
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
          </div>
        ) : contributors.length === 0 ? (
          <div className="py-12 text-center px-6">
            <Trophy size={36} color="#F28C82" opacity={0.3} />
            <p className="text-sm text-[#4A2C2A]/40 mt-3">{t('bebaSquad.noContributors')}</p>
          </div>
        ) : (
          <>
            {/* Podium — top 3 */}
            <div className="px-4 pt-6 pb-4">
              <div className="flex items-end justify-center gap-2 mb-2">
                {podium.map((slot, i) => {
                  if (!slot) return <div key={i} className="flex-1" />;
                  const { rank, contributor, medal, heightCls, color } = slot;
                  return (
                    <div key={contributor.id} className="flex-1 flex flex-col items-center">
                      {/* Avatar + medal */}
                      <div className="relative">
                        {contributor.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={contributor.avatar_url}
                            alt={name(contributor)}
                            className="w-12 h-12 rounded-full object-cover"
                          />
                        ) : (
                          // eslint-disable-next-line react/forbid-dom-props -- dynamic medal color
                          <div
                            className="w-12 h-12 rounded-full flex items-center justify-center font-bold text-white"
                            style={{ backgroundColor: color }}
                          >
                            {name(contributor).charAt(0)}
                          </div>
                        )}
                        <span className="absolute -top-1 -right-1 text-lg">{medal}</span>
                      </div>
                      {/* Name + points */}
                      <p className="text-[11px] font-semibold text-[#4A2C2A] mt-1.5 text-center truncate w-full px-1">
                        {name(contributor).split(' ')[0]}
                      </p>
                      <p className="text-[10px] text-[#4A2C2A]/55">{contributor.total_points} pts</p>
                      {/* Podium block — height encodes rank */}
                      {/* eslint-disable-next-line react/forbid-dom-props -- dynamic medal tint */}
                      <div
                        className={`${heightCls} w-full mt-1.5 rounded-t-xl flex items-start justify-center pt-1`}
                        style={{ backgroundColor: `${color}33` }}
                      >
                        <span className="text-base font-bold" style={{ color }}>
                          {rank}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Ranks 4-20 */}
            {rest.length > 0 && (
              <div className="px-4 pb-6">
                <p className="text-[10px] font-semibold text-[#4A2C2A]/50 uppercase tracking-wider mb-2">
                  {t('bebaSquad.leaderboard')}
                </p>
                <div className="bg-[#F5E5DD]/30 rounded-2xl divide-y divide-[#F5E5DD]">
                  {rest.map((c, i) => (
                    <div key={c.id} className="flex items-center gap-3 px-3 py-2.5">
                      <span className="w-7 text-center text-xs font-bold text-[#4A2C2A]/45">
                        {i + 4}
                      </span>
                      {c.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.avatar_url} alt={name(c)} className="w-8 h-8 rounded-full object-cover" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[#F28C82]/20 flex items-center justify-center text-xs font-bold text-[#F28C82]">
                          {name(c).charAt(0)}
                        </div>
                      )}
                      <p className="flex-1 text-sm text-[#4A2C2A] truncate">{name(c)}</p>
                      <p className="text-xs font-semibold text-[#F28C82]">{c.total_points} pts</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
