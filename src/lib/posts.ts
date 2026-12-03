export type Post = {
  slug: string;
  title: string;
  date: string;
  summary: string;
  content: string;
};

// DB 대신 사용하는 연습용 글 목록 — slug가 URL의 [slug]와 매칭됨
export const posts: Post[] = [
  {
    slug: "dynamic-routing",
    title: "What is dynamic routing?",
    date: "2026-07-03",
    summary: "How one page.tsx handles many URLs",
    content:
      "Wrapping a folder name in brackets, like [slug], passes that part of the URL as a variable. Example: /blog/dynamic-routing → slug = \"dynamic-routing\"",
  },
  {
    slug: "app-router-basics",
    title: "App Router basics",
    date: "2026-07-02",
    summary: "The src/app folder layout and the role of page.tsx",
    content:
      "In the App Router, the folder structure is the URL path. page.tsx renders the screen, and layout.tsx is the shared layout around pages.",
  },
  {
    slug: "server-components",
    title: "Server Component",
    date: "2026-07-01",
    summary: "Components rendered on the server without 'use client'",
    content:
      "Server Components are not included in the browser JavaScript bundle. They can fetch data and talk to the database on the server, which is the default model in the App Router.",
  },
];

export function getPostBySlug(slug: string): Post | undefined {
  return posts.find((post) => post.slug === slug);
}

export function getAllPostSlugs(): string[] {
  return posts.map((post) => post.slug);
}
