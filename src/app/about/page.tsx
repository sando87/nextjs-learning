import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About | nextjs-learning",
  description: "About this Next.js learning project",
};

export default function AboutPage() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-black">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-16">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          About
        </h1>
        <p className="text-lg leading-8 text-zinc-600 dark:text-zinc-400">
          This project is a practice app for learning the Next.js App Router,
          TypeScript, and Tailwind CSS.
        </p>
        <p className="leading-7 text-zinc-600 dark:text-zinc-400">
          Each folder maps to one URL path. This file is{" "}
          <code className="rounded bg-zinc-200 px-1.5 py-0.5 text-sm dark:bg-zinc-800">
            src/app/about/page.tsx
          </code>
          , so it is available at{" "}
          <code className="rounded bg-zinc-200 px-1.5 py-0.5 text-sm dark:bg-zinc-800">
            /about
          </code>
          .
        </p>
      </main>
    </div>
  );
}
