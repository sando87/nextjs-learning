import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CommentForm from "@/components/CommentForm";
import CommentList from "@/components/CommentList";
import { getCommentsBySlug } from "@/lib/comments-store";
import { fetchPostBySlug } from "@/lib/posts-api";
import { getAllPostSlugs } from "@/lib/posts";
import { createClient } from "@/lib/supabase/server";

type Props = {
  params: Promise<{ slug: string }>;
};

// 빌드 시 알려진 slug 페이지를 미리 생성
export function generateStaticParams() {
  return getAllPostSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await fetchPostBySlug(slug);

  if (!post) {
    return { title: "Post not found" };
  }

  return {
    title: `${post.title} | Blog`,
    description: post.summary,
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const supabase = await createClient();
  const [post, comments, { data: { user } }] = await Promise.all([
    fetchPostBySlug(slug),
    getCommentsBySlug(slug),
    supabase.auth.getUser(),
  ]);

  if (!post) {
    notFound();
  }

  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-black">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-16">
        <Link
          href="/blog"
          className="text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          ← Blog list
        </Link>
        <article>
          <p className="text-sm text-zinc-500">{post.date}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {post.title}
          </h1>
          <p className="mt-6 leading-8 text-zinc-600 dark:text-zinc-400">
            {post.content}
          </p>
        </article>
        <section className="flex flex-col gap-4 border-t border-zinc-200 pt-8 dark:border-zinc-800">
          <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
            Comments ({comments.length})
          </h2>
          <CommentList comments={comments} />
          {user ? (
            <CommentForm slug={slug} />
          ) : (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              <Link
                href="/login"
                className="font-medium text-zinc-950 underline dark:text-zinc-50"
              >
                Log in
              </Link>{" "}
              to leave a comment.
            </p>
          )}
        </section>
        <p className="rounded-lg bg-zinc-200 px-4 py-3 text-sm text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
          Current URL slug:{" "}
          <code className="font-mono font-semibold">{slug}</code>
        </p>
      </main>
    </div>
  );
}
