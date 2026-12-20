import Link from "next/link"

export function AdminSearch({ path, query, placeholder }: { path: string; query: string; placeholder: string }) {
  return <form action={path} className="panel admin-search" role="search" aria-label="Search moderation records">
    <label className="field"><span>Search records</span><input type="search" name="q" defaultValue={query} placeholder={placeholder} maxLength={80} /></label>
    <button className="action action-primary">Search</button>
    {query && <Link className="text-action" href={path}>Clear search</Link>}
  </form>
}

export function AdminPagination({ path, query, page, more }: { path: string; query: string; page: number; more: boolean }) {
  if (!more && page === 1) return null
  const href = (p: number) => `${path}?${new URLSearchParams({ q: query, p: String(p) })}`
  return <nav className="pagination" aria-label="Moderation results pages">
    {page > 1 && <Link className="action action-outline" href={href(page - 1)}>Previous</Link>}
    <span>Page {page}</span>
    {more && page < 1000 && <Link className="action action-outline" href={href(page + 1)}>Next</Link>}
  </nav>
}
