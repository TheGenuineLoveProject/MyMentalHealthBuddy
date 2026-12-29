import { useEffect, useState } from "react";
import { Link } from "wouter";
import { apiRequest } from "../../lib/queryClient";
import SEO from "../../components/SEO";
import styles from "./ContactMessages.module.css";

export default function ContactMessages() {
  const [page, setPage] = useState(1);
  const [request, setRequest] = useState(0);
  const [result, setResult] = useState(null);

  // Keep private text in this mounted view only, outside the shared query cache.
  useEffect(() => {
    let current = true;
    setResult(null);
    apiRequest("GET", `/api/admin/contact-messages?page=${page}`).then(data => {
      if (!data?.ok || !Array.isArray(data.messages)) throw new Error("Invalid inbox response");
      if (current) setResult(data);
    }).catch(error => {
      if (current) setResult({ error: [401, 403].includes(error.status)
        ? "Administrator sign-in is required." : "Unable to load messages. Please try again." });
    });
    return () => { current = false; };
  }, [page, request]);

  return (
    <section className={styles.inbox} aria-labelledby="inbox-title">
      <SEO title="Contact messages — Admin" noindex />
      <Link href="/admin">← Admin dashboard</Link>
      <h1 id="inbox-title">Contact messages</h1>
      <p>Newest first · Read-only</p>
      {!result && <p role="status">Loading messages…</p>}
      {result?.error && <p role="alert">{result.error}</p>}
      <button disabled={!result} onClick={() => setRequest(n => n + 1)}>{result?.error ? "Retry" : "Refresh"}</button>
      {result?.messages?.length === 0 && <p role="status">No messages on this page.</p>}
      {result?.messages?.map(({ id, name, email, message, createdAt }) => (
        <article key={id}>
          <time dateTime={createdAt}>{new Date(createdAt).toLocaleString()}</time>
          <h2>{name}</h2>
          <a href={`mailto:${email}`}>{email}</a>
          <p>{message}</p>
        </article>
      ))}
      {(page > 1 || result?.hasMore) && <nav aria-label="Inbox pages">
        <button disabled={!result || page === 1} onClick={() => setPage(page - 1)}>Newer</button>
        <span>Page {page}</span>
        <button disabled={!result?.hasMore} onClick={() => setPage(page + 1)}>Older</button>
      </nav>}
    </section>
  );
}
