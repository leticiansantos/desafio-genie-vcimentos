// Markdown of Genie answers at the size of the page: headings as section titles, compact tables, citations as small numbers.
export const MD = [
  '[&>*:first-child]:hidden [&>*:last-child]:max-w-full [&>*:last-child]:w-full',
  '[&_h1]:text-base [&_h1]:font-semibold [&_h1]:mt-1 [&_h1]:mb-1.5 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:mt-3 [&_h2]:mb-1',
  '[&_h3]:text-sm [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1 [&_h4]:text-sm [&_h4]:font-medium',
  '[&_p]:leading-relaxed [&_table]:my-2 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground',
  '[&_sup]:ml-0.5 [&_sup_a]:no-underline [&_sup_a]:rounded [&_sup_a]:bg-[var(--brand-soft)] [&_sup_a]:px-1 [&_sup_a]:text-[10px] [&_sup_a]:font-semibold [&_sup_a]:text-[var(--brand)]',
  '[&_.bg-muted]:bg-card',
].join(' ');
