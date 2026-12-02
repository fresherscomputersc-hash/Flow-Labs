'use client';

import { useState, useEffect } from 'react';
import { BookOpen, Plus, Trash2, Eye, EyeOff, RefreshCw, CheckCircle2, Edit3 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface BlogRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  read_time: string;
  content: string[];
  author_id?: string;
  author_name: string;
  author_role: string;
  author_initials: string;
  published: boolean;
  published_at?: string;
  created_at: string;
}

interface BlogManagerProps {
  currentUser: {
    userId?: string;
    userName: string;
    userRole: string;
    userInitials: string;
  };
  isFounder: boolean;
}

export default function BlogManager({ currentUser, isFounder }: BlogManagerProps) {
  const [posts, setPosts] = useState<BlogRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  // Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Systems & Architecture');
  const [bodyText, setBodyText] = useState('');
  const [publishNow, setPublishNow] = useState(true);

  const loadPosts = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('blog_posts')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) console.warn('Blog load notice:', error.message);
      if (data) setPosts(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosts();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setCategory('Systems & Architecture');
    setBodyText('');
    setPublishNow(true);
  };

  const handleEdit = (post: BlogRow) => {
    setEditingId(post.id);
    setTitle(post.title);
    setDescription(post.description);
    setCategory(post.category);
    setBodyText(Array.isArray(post.content) ? post.content.join('\n\n') : '');
    setPublishNow(post.published);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !bodyText.trim()) return;

    setSaving(true);
    setNotice('');
    try {
      const paragraphs = bodyText
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean);
      const wordCount = bodyText.trim().split(/\s+/).length;
      const readTime = `${Math.max(2, Math.ceil(wordCount / 180))} min read`;
      const slugBase = title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

      if (editingId) {
        const { error } = await supabase
          .from('blog_posts')
          .update({
            title: title.trim(),
            description: description.trim() || paragraphs[0]?.slice(0, 160) || '',
            category,
            read_time: readTime,
            content: paragraphs,
            published: publishNow,
            published_at: publishNow ? new Date().toISOString() : null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingId);
        if (error) throw error;
        setNotice('Article updated.');
      } else {
        const slug = `${slugBase || 'article'}-${Math.floor(100 + Math.random() * 899)}`;
        const { error } = await supabase.from('blog_posts').insert([
          {
            slug,
            title: title.trim(),
            description: description.trim() || paragraphs[0]?.slice(0, 160) || '',
            category,
            read_time: readTime,
            content: paragraphs,
            author_id: currentUser.userId || null,
            author_name: currentUser.userName,
            author_role: currentUser.userRole,
            author_initials: currentUser.userInitials,
            published: publishNow,
            published_at: publishNow ? new Date().toISOString() : null,
          },
        ]);
        if (error) throw error;
        setNotice(publishNow ? 'Article published to /blog.' : 'Draft saved.');
      }

      resetForm();
      await loadPosts();
    } catch (err: any) {
      alert(err.message || 'Failed to save article. Ensure 0015_blog_posts.sql migration has been run.');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (post: BlogRow) => {
    const next = !post.published;
    const { error } = await supabase
      .from('blog_posts')
      .update({ published: next, published_at: next ? new Date().toISOString() : null })
      .eq('id', post.id);
    if (error) {
      alert(error.message);
      return;
    }
    await loadPosts();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this article permanently?')) return;
    const { error } = await supabase.from('blog_posts').delete().eq('id', id);
    if (error) {
      alert(error.message);
      return;
    }
    if (editingId === id) resetForm();
    await loadPosts();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-wider text-cyan-400">Editorial Studio</div>
          <h2 className="font-display text-xl font-normal text-[#F4F4F0] mt-0.5">Engineering Blog &amp; Articles</h2>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/blog"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 border border-white/15 text-xs font-mono text-slate-300 hover:text-white hover:border-white/30 transition-colors"
          >
            View /blog &rarr;
          </a>
          <button
            type="button"
            onClick={loadPosts}
            disabled={loading}
            className="p-2 border border-white/10 text-slate-300 hover:text-white hover:border-white/25 transition-colors"
            title="Refresh articles"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs font-mono flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button onClick={() => setNotice('')} className="text-emerald-400/70 hover:text-emerald-300">×</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editor */}
        <form onSubmit={handleSave} className="lg:col-span-6 border border-white/10 bg-[#090C14] p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <span className="font-mono text-xs text-white font-medium">
              {editingId ? 'Edit Article' : 'Write New Article'}
            </span>
            {editingId && (
              <button type="button" onClick={resetForm} className="font-mono text-[11px] text-slate-400 hover:text-white">
                Cancel edit
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-[11px] text-slate-400">Title</label>
            <input
              type="text"
              required
              placeholder="e.g. Zero-Downtime PostgreSQL Migrations in Production"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 bg-[#06080D] border border-white/15 text-white text-xs focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block font-mono text-[11px] text-slate-400">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 bg-[#06080D] border border-white/15 text-white font-mono text-xs focus:outline-none focus:border-cyan-400"
              >
                <option value="Systems & Architecture">Systems &amp; Architecture</option>
                <option value="Web Strategy">Web Strategy</option>
                <option value="Applied AI">Applied AI</option>
                <option value="Security & DevOps">Security &amp; DevOps</option>
                <option value="Engineering">Engineering</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block font-mono text-[11px] text-slate-400">Author</label>
              <div className="px-3 py-2 bg-[#06080D] border border-white/10 text-slate-300 font-mono text-xs truncate">
                {currentUser.userName} ({currentUser.userRole})
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-[11px] text-slate-400">Summary / Excerpt</label>
            <input
              type="text"
              placeholder="Concise 1-2 sentence summary for the article card..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 bg-[#06080D] border border-white/15 text-white text-xs focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-[11px] text-slate-400">
              Article Body (separate paragraphs with a blank line)
            </label>
            <textarea
              rows={8}
              required
              placeholder="Write your engineering notes, architecture decisions, and production lessons..."
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="w-full px-3 py-2 bg-[#06080D] border border-white/15 text-white text-xs leading-relaxed focus:outline-none focus:border-cyan-400"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={publishNow}
              onChange={(e) => setPublishNow(e.target.checked)}
              className="border-white/20 bg-[#06080D]"
            />
            <span>Publish immediately to /blog</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 bg-[#F4F4F0] text-[#06080D] font-mono font-semibold text-xs py-2.5 hover:bg-cyan-300 transition-colors disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : editingId ? 'Save Changes' : publishNow ? 'Publish Article' : 'Save Draft'}</span>
          </button>
        </form>

        {/* Articles List */}
        <div className="lg:col-span-6 space-y-3">
          {posts.map((post) => {
            const canModify = isFounder || post.author_id === currentUser.userId;
            return (
              <div key={post.id} className="border border-white/10 bg-[#090C14]/70 p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap font-mono text-[10px]">
                      <span className="px-2 py-0.5 border border-white/10 text-slate-300">{post.category}</span>
                      <span className={post.published ? 'text-emerald-400' : 'text-amber-400'}>
                        ● {post.published ? 'Published' : 'Draft'}
                      </span>
                      <span className="text-slate-500">{post.read_time}</span>
                    </div>
                    <h3 className="font-display text-base text-white">{post.title}</h3>
                    <p className="text-slate-400 line-clamp-2">{post.description}</p>
                  </div>

                  {canModify && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEdit(post)}
                        className="p-1.5 border border-white/10 text-slate-300 hover:text-white hover:border-white/25"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePublish(post)}
                        className="p-1.5 border border-white/10 text-slate-300 hover:text-white hover:border-white/25"
                        title={post.published ? 'Unpublish' : 'Publish'}
                      >
                        {post.published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(post.id)}
                        className="p-1.5 border border-rose-500/20 text-rose-400 hover:bg-rose-500/10"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-white/5 flex items-center justify-between font-mono text-[10px] text-slate-500">
                  <span>By {post.author_name}</span>
                  <span>{new Date(post.created_at).toLocaleDateString('en-IN')}</span>
                </div>
              </div>
            );
          })}

          {posts.length === 0 && (
            <div className="border border-white/10 bg-[#090C14]/40 p-8 text-center text-xs font-mono text-slate-500 space-y-2">
              <BookOpen className="w-5 h-5 mx-auto text-slate-500" />
              <div>No team articles in database yet. Write your first post on the left.</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
