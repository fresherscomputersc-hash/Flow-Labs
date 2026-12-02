'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight, Clock, X } from 'lucide-react';
import { BLOG_POSTS, BlogPost } from '@/lib/posts';
import { supabase } from '@/lib/supabase';

export function LiveBlogFeed() {
  const [livePosts, setLivePosts] = useState<(BlogPost & { isLive?: boolean })[]>([]);
  const [activePost, setActivePost] = useState<BlogPost | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const { data } = await supabase
          .from('blog_posts')
          .select('*')
          .eq('published', true)
          .order('published_at', { ascending: false });

        if (data && data.length > 0) {
          const mapped = data.map((row: any) => ({
            slug: row.slug,
            title: row.title,
            description: row.description,
            category: row.category,
            readTime: row.read_time || '5 min read',
            date: new Date(row.published_at || row.created_at).toLocaleDateString('en-IN', {
              month: 'long',
              year: 'numeric',
            }),
            author: {
              name: row.author_name || 'Flow Labs',
              role: row.author_role || 'Engineer',
              avatar: row.author_initials || 'FL',
            },
            content: Array.isArray(row.content) ? row.content : [],
            isLive: true,
          }));
          setLivePosts(mapped);
        }
      } catch {
        // fallback to static posts only
      }
    }
    load();
  }, []);

  const staticSlugs = new Set(BLOG_POSTS.map((p) => p.slug));
  const combined = [...livePosts.filter((p) => !staticSlugs.has(p.slug)), ...BLOG_POSTS];

  return (
    <>
      <section className="grid grid-cols-1 md:grid-cols-3 border border-white/10 divide-y md:divide-y-0 md:divide-x divide-white/10 bg-[#090C14]/60">
        {combined.map((post) => {
          const isStatic = staticSlugs.has(post.slug);
          return (
            <article
              key={post.slug}
              className="p-7 flex flex-col justify-between space-y-6 hover:bg-white/[0.02] transition-colors"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-cyan-400 text-[11px]">{post.category}</span>
                  <span className="text-slate-500 flex items-center gap-1.5 text-[11px]">
                    <Clock className="w-3 h-3" />
                    {post.readTime}
                  </span>
                </div>

                <h2 className="font-display text-xl font-normal text-[#F4F4F0] leading-snug">
                  {isStatic ? (
                    <Link href={`/blog/${post.slug}`} className="hover:text-cyan-300 transition-colors">
                      {post.title}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActivePost(post)}
                      className="text-left hover:text-cyan-300 transition-colors"
                    >
                      {post.title}
                    </button>
                  )}
                </h2>

                <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">{post.description}</p>
              </div>

              <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-6 h-6 border border-white/15 bg-white/[0.03] flex items-center justify-center font-mono text-[10px] text-cyan-400">
                    {post.author.avatar}
                  </div>
                  <div>
                    <div className="text-xs font-medium text-white">{post.author.name}</div>
                    <div className="text-[10px] font-mono text-slate-500">{post.date}</div>
                  </div>
                </div>

                {isStatic ? (
                  <Link
                    href={`/blog/${post.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-300 hover:text-white transition-colors"
                  >
                    <span>Read</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActivePost(post)}
                    className="inline-flex items-center gap-1.5 text-xs font-mono text-cyan-400 hover:text-cyan-300 transition-colors"
                  >
                    <span>Read</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {activePost && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActivePost(null)}
        >
          <div
            className="max-w-2xl w-full max-h-[85vh] overflow-y-auto bg-[#090C14] border border-white/15 p-7 sm:p-9 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
              <div className="space-y-1.5">
                <div className="font-mono text-[11px] text-cyan-400">
                  {activePost.category} · {activePost.readTime}
                </div>
                <h2 className="font-display text-2xl sm:text-3xl text-[#F4F4F0]">{activePost.title}</h2>
                <div className="font-mono text-xs text-slate-400">
                  By {activePost.author.name} · {activePost.date}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivePost(null)}
                className="p-1.5 border border-white/10 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-slate-300 text-sm sm:text-base leading-relaxed">
              {activePost.content.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
