import type { Topic } from "./types";

export const problemTopics1: Topic[] = [
  {
    id: "url-shortener",
    category: "problems",
    title: "Design a URL Shortener",
    summary:
      "The classic warm-up problem: generate short unique codes, redirect with very low latency at a 100:1 read/write ratio, and track clicks without slowing redirects down.",
    level: "Beginner",
    minutes: 25,
    lesson: [
      {
        heading: "1. Clarify the requirements",
        paragraphs: [
          "Always start by pinning down scope. A URL shortener looks trivial, but the interviewer wants to see you separate what the system **must** do from what would be nice, and turn vague goals into numbers.",
        ],
        bullets: [
          "**Functional:** create a short URL from a long URL; visiting the short URL redirects to the long URL; optional custom alias; optional expiration date; basic click analytics.",
          "**Non-functional:** redirects must be fast (p99 < 50ms at the server), highly available (redirects are the product: if they fail, every link on the internet that uses us breaks), short codes must be unique, and the system must not be an open redirect for abuse.",
          "**Out of scope (say it explicitly):** user accounts and dashboards, link editing, QR codes.",
        ],
      },
      {
        heading: "2. Back-of-the-envelope estimates",
        paragraphs: [
          "Estimate only what changes a decision. Here the numbers tell us: reads dominate, storage is small, and the code space must last years.",
        ],
        table: {
          headers: ["Quantity", "Assumption", "Result"],
          rows: [
            ["New URLs", "100M / month", "≈ 40 writes/sec average, ~200/sec peak"],
            ["Redirects", "100:1 read/write", "≈ 4,000 reads/sec average, ~20,000/sec peak"],
            ["Storage per URL", "~500 bytes (long URL + metadata)", "100M × 12 × 5 years × 500B ≈ 3 TB"],
            ["Code length", "Base62, 7 characters", "62⁷ ≈ 3.5 trillion codes, enough for centuries"],
          ],
        },
        callout: {
          kind: "tip",
          text: "Mention that 3 TB fits on a single modern database node, so sharding is a later concern, not a day-one requirement. Interviewers reward not over-engineering.",
        },
      },
      {
        heading: "3. Core entities and API",
        paragraphs: ["Two entities are enough: **Url** (code, long_url, created_at, expires_at, owner) and **ClickEvent** (code, timestamp, referrer, country)."],
        code: {
          language: "http",
          content: `POST /urls
  body: { "longUrl": "https://example.com/very/long", "alias"?: "sale", "expiresAt"?: "2027-01-01" }
  201 → { "shortUrl": "https://sho.rt/aZ3kP9x" }
  409 → alias already taken

GET /{code}
  302 Location: https://example.com/very/long
  404 → unknown or expired code`,
        },
      },
      {
        heading: "4. Generating unique short codes",
        paragraphs: [
          "This is the heart of the problem. There are three common approaches; know all three and pick one with a reason.",
        ],
        bullets: [
          "**Hash and truncate:** take MD5/SHA of the long URL and keep the first 7 Base62 characters. Simple and deterministic, but different URLs can collide, so every insert needs a uniqueness check and a retry with a salt.",
          "**Global counter + Base62:** a counter (Redis `INCR` or a DB sequence) yields 1, 2, 3…; encode it in Base62. No collisions ever. The drawback is that codes are sequential and guessable, which you fix by shuffling bits or encrypting the number with a small block cipher.",
          "**Pre-allocated ranges (ticket server):** each write server leases a block of 10,000 IDs from the counter and hands them out locally. The counter is hit once per 10,000 writes, and a crashed server only wastes the unused part of its range.",
        ],
        callout: {
          kind: "tip",
          text: "A strong answer: counter-based ranges for guaranteed uniqueness, plus an ID permutation so codes are not enumerable. Custom aliases skip the generator and rely on a unique constraint.",
        },
      },
      {
        heading: "5. Making redirects fast",
        paragraphs: [
          "Redirects are 99% of traffic, so they get their own stateless **Redirect Service**, scaled independently of writes. The lookup path is: **Redis cache → database on a miss → write the result back into the cache**.",
          "URLs follow a power-law: a small set of links gets most of the clicks, so even a modest cache achieves a 90%+ hit rate. A CDN or edge cache in front can absorb viral links entirely.",
        ],
        table: {
          headers: ["Status code", "Behaviour", "Use when"],
          rows: [
            ["301 Moved Permanently", "Browsers cache the redirect; later clicks never reach us", "You want minimum load and don't need analytics"],
            ["302 Found", "Every click hits our service", "You need accurate click counts (most real shorteners)"],
          ],
        },
      },
      {
        heading: "6. Click analytics without slowing redirects",
        paragraphs: [
          "Never write to the analytics store synchronously in the redirect path. The Redirect Service publishes a small click event to a **message queue** and returns immediately. A **stream processor** aggregates counts per code per minute and writes them to an analytics store or data warehouse.",
        ],
      },
      {
        heading: "7. Choosing the database",
        paragraphs: [
          "The access pattern is a pure key-value lookup by code, with no joins. Both choices are defensible: **PostgreSQL** with a primary key on `code` (simple, transactional, unique constraint for aliases) or **DynamoDB/Cassandra** (horizontal scale built in). At 3 TB and 200 writes/sec, a Postgres primary with read replicas is enough; say you'd shard by `code` hash if growth demands it.",
        ],
      },
    ],
    architecture: {
      caption: "Write path (top) and read path (bottom) are separate services so each can scale on its own. Click tracking is asynchronous.",
      nodes: [
        { id: "client", kind: "client", label: "Browser / App", x: 0, y: 200 },
        { id: "cdn", kind: "cdn", label: "CDN / Edge", x: 240, y: 340 },
        { id: "lb", kind: "lb", x: 230, y: 160 },
        { id: "write", kind: "service", label: "Write Service", x: 520, y: 60 },
        { id: "redirect", kind: "service", label: "Redirect Service", x: 520, y: 330 },
        { id: "counter", kind: "cache", label: "ID Range Allocator", x: 800, y: -40 },
        { id: "db", kind: "sql", label: "URL DB (primary)", x: 805, y: 100 },
        { id: "replica", kind: "sql", label: "Read Replica", x: 805, y: 240 },
        { id: "cache", kind: "cache", label: "Redis: code → URL", x: 800, y: 380 },
        { id: "queue", kind: "queue", label: "Click Events", x: 520, y: 500 },
        { id: "stream", kind: "stream", label: "Click Aggregator", x: 800, y: 520 },
        { id: "analytics", kind: "warehouse", label: "Analytics Store", x: 1080, y: 520 },
      ],
      edges: [
        ["client", "lb", "POST /urls"],
        ["client", "cdn", "GET /{code}"],
        ["cdn", "lb", "miss"],
        ["lb", "write"],
        ["lb", "redirect"],
        ["write", "counter", "lease ID range"],
        ["write", "db", "INSERT"],
        ["db", "replica", "replicate"],
        ["redirect", "cache", "1. lookup"],
        ["redirect", "replica", "2. on miss"],
        ["redirect", "queue", "click event"],
        ["queue", "stream"],
        ["stream", "analytics", "counts/min"],
      ],
    },
    walkthrough: [
      { title: "Create: request arrives", detail: "The client sends `POST /urls`. The load balancer routes it to any Write Service instance (they are stateless)." },
      { title: "Create: get a unique ID", detail: "The Write Service takes the next number from its locally leased ID range (refilling from the allocator every 10,000 IDs), permutes it, and Base62-encodes it into a 7-character code." },
      { title: "Create: persist", detail: "It inserts `(code, long_url, expires_at)` into the primary database. For custom aliases, the unique constraint on `code` rejects duplicates with 409." },
      { title: "Redirect: edge first", detail: "`GET /{code}` hits the CDN. Popular links are served straight from the edge cache with a short TTL." },
      { title: "Redirect: cache lookup", detail: "On a CDN miss, the Redirect Service looks up `code` in Redis. A hit returns a 302 in about 1ms." },
      { title: "Redirect: database fallback", detail: "On a cache miss, it reads from a replica, writes the result into Redis with a TTL, then responds. Unknown or expired codes return 404." },
      { title: "Analytics: fire-and-forget", detail: "After responding, the service publishes a click event to the queue. The aggregator rolls events up per minute and writes them to the analytics store." },
    ],
    cases: [
      { scenario: "Two users submit the same long URL", handling: "With counter-based IDs they get two different codes, which is usually fine. If dedupe is required, add an index on `hash(long_url)` and return the existing code." },
      { scenario: "A custom alias is already taken", handling: "The insert fails on the primary-key constraint and the API returns 409 Conflict. There is no race, because the database enforces uniqueness atomically." },
      { scenario: "A Write Service instance crashes mid-range", handling: "The unused IDs in its range are simply skipped. Gaps are harmless; uniqueness is preserved because ranges never overlap." },
      { scenario: "A link goes viral (millions of clicks per minute)", handling: "The CDN and Redis absorb the load. To avoid a hot Redis key, keep a tiny in-process LRU cache in each Redirect Service instance as well." },
      { scenario: "Redis goes down", handling: "Redirects fall back to the read replicas. Latency rises but the service stays up. Replicas are sized to survive a cold cache for a few minutes." },
      { scenario: "Expired links", handling: "The redirect path checks `expires_at` and returns 404 (or 410 Gone). A nightly cleanup job deletes expired rows and their cache entries." },
      { scenario: "Replication lag right after creation", handling: "A brand-new link may not be on the replica yet. On a replica miss, retry against the primary before returning 404." },
      { scenario: "Malicious or phishing URLs", handling: "Check new URLs against a blocklist / Safe Browsing API at creation time, and rate-limit creation per IP or API key." },
    ],
    tradeoffs: [
      { option: "Hash + truncate", pros: "Stateless; the same URL can map to the same code", cons: "Collisions need check-and-retry; longer codes to keep collisions rare" },
      { option: "Counter + Base62", pros: "Zero collisions; shortest possible codes", cons: "Needs a coordinated counter; codes are guessable unless permuted" },
      { option: "Pre-allocated ID ranges", pros: "Counter is rarely touched; scales to many writers", cons: "Gaps in the sequence; slightly more moving parts" },
      { option: "301 vs 302", pros: "301 cuts load to near zero for repeat visitors", cons: "301 hides clicks from analytics and makes changing destinations impossible" },
    ],
    interviewQuestions: [
      { question: "How do you guarantee two servers never generate the same code?", answer: "Each server leases a disjoint ID range from a single allocator (Redis INCRBY or a DB sequence). Because ranges never overlap, codes are unique without any per-request coordination." },
      { question: "Why not just use a random 7-character string?", answer: "It works, but collisions grow with the number of stored codes (birthday problem), so you must check the DB on every insert. A counter avoids the check entirely." },
      { question: "How would you handle 10× more traffic?", answer: "Redirects are stateless and cached: add Redirect Service instances and Redis replicas, and lean on the CDN. Writes are still low; if storage grows, shard the URL table by hash(code)." },
      { question: "Where do you store analytics, and why not in the URL table?", answer: "Incrementing a counter row on every click creates write contention and slows redirects. Click events go through a queue to a separate analytics store, aggregated per minute." },
      { question: "How do you stop the service being used for spam?", answer: "Rate-limit creation, scan URLs against blocklists, allow reporting, and be able to disable a code quickly (a cache delete plus a DB flag)." },
    ],
    keyTakeaways: [
      "Separate the read path from the write path; they differ by 100× in traffic.",
      "Counter + Base62 (with leased ranges) gives guaranteed-unique, short codes.",
      "Cache aggressively: Redis plus CDN for viral links, and a small local cache to avoid hot keys.",
      "Use 302 when you need analytics; capture clicks asynchronously through a queue.",
      "Handle the boring cases out loud: aliases, expiry, replication lag, abuse.",
    ],
    challenges: [
      {
        id: "custom-domains",
        title: "Branded custom domains",
        level: "Intermediate",
        description: "Let businesses use their own domain (e.g. `go.shop.com/sale`) instead of the shared one. The same code can now exist under different domains.",
        requirements: [
          "Change the key from `code` to `(domain, code)` in the database and cache",
          "Show how a custom domain's DNS and TLS certificate reach your load balancer",
          "Add a Domain Service that verifies domain ownership",
        ],
        hints: ["Customers add a CNAME to your edge; issue certificates automatically (ACME / Let's Encrypt).", "Cache key becomes `domain:code`."],
      },
      {
        id: "realtime-analytics",
        title: "Real-time analytics dashboard",
        level: "Intermediate",
        description: "Link owners want live click counts by country and referrer, updated every few seconds.",
        requirements: [
          "Enrich click events with country (GeoIP) and referrer",
          "Stream processor maintains per-minute aggregates",
          "Dashboard API reads aggregates, never raw events",
          "A WebSocket or polling channel pushes updates to the dashboard",
        ],
        hints: ["Store aggregates in a time-series or OLAP store (ClickHouse, Druid).", "Keep raw events in object storage for re-processing."],
      },
      {
        id: "link-safety",
        title: "Malicious link protection",
        level: "Intermediate",
        description: "Detect phishing and malware links at creation time and after the fact, and block them within minutes.",
        requirements: [
          "Synchronous blocklist check on creation",
          "Asynchronous deep scan worker for new links",
          "A kill switch that disables a code everywhere (DB, Redis, CDN purge)",
        ],
        hints: ["Use an external Safe Browsing API.", "A disabled code should redirect to a warning page."],
      },
      {
        id: "multi-region",
        title: "Global multi-region redirects",
        level: "Advanced",
        description: "Serve redirects from 3 regions (US, EU, Asia) with < 30ms latency everywhere and survive the loss of a whole region.",
        requirements: [
          "Redirect Service + cache in each region",
          "Decide where writes go and how URLs replicate across regions",
          "Explain how ID generation stays unique across regions",
          "GeoDNS or anycast routing to the nearest region",
        ],
        hints: ["Give each region its own ID prefix or range, so no cross-region coordination is needed.", "Async cross-region replication is fine: a link created seconds ago rarely goes global instantly."],
      },
    ],
  },
  {
    id: "chat-app",
    category: "problems",
    title: "Design a Chat App (WhatsApp / Messenger)",
    summary:
      "Real-time 1:1 and group messaging for 500M users: persistent connections, guaranteed delivery with receipts, per-conversation ordering, presence, offline push and multi-device sync.",
    level: "Advanced",
    minutes: 35,
    lesson: [
      {
        heading: "1. Clarify the requirements",
        paragraphs: [
          "Chat is a problem about **delivery guarantees under unreliable networks**. Phones drop off Wi-Fi, apps get killed in the background, and users expect every message to arrive exactly once and in order. Scope it before drawing anything.",
        ],
        bullets: [
          "**Functional:** 1:1 chat; group chat (up to 256 members); sent / delivered / read receipts; online presence and last seen; offline delivery with push notifications; message history synced across a user's devices (phone + web); image and video attachments.",
          "**Non-functional:** end-to-end delivery latency < 300ms when both users are online; **no message loss** once the server acknowledges it; ordering preserved within a conversation; high availability (chat is a daily-habit product); 500M DAU.",
          "**Out of scope (say it explicitly):** voice/video calls, end-to-end encryption key exchange details, stories, payments.",
        ],
      },
      {
        heading: "2. Back-of-the-envelope estimates",
        paragraphs: ["The numbers drive three decisions: how many connection servers we need, which database can absorb the write rate, and how big media storage gets."],
        table: {
          headers: ["Quantity", "Assumption", "Result"],
          rows: [
            ["Messages", "500M DAU × 40 messages/day", "20B/day ≈ 230k writes/sec average, ~1M/sec peak"],
            ["Concurrent connections", "~30% of DAU online at peak", "≈ 150M open WebSockets"],
            ["Connection servers", "~100k connections per server", "≈ 1,500 chat servers at peak"],
            ["Text storage", "20B × ~200 bytes", "≈ 4 TB/day, ~1.5 PB/year before replication"],
            ["Media", "5% of messages carry ~500 KB media", "≈ 500 TB/day: object storage + CDN, never the message DB"],
          ],
        },
        callout: {
          kind: "tip",
          text: "1M writes/sec of append-only, partition-by-conversation data is the textbook fit for a wide-column store like Cassandra or ScyllaDB. Say so, and say why a single relational primary would not cope.",
        },
      },
      {
        heading: "3. Core entities and API",
        paragraphs: [
          "Entities: **User**, **Conversation** (id, type 1:1 or group, member list), **Message** (conversation_id, message_id, sender_id, client_msg_id, body or media_url, created_at), **Receipt** (message_id, user_id, status) and **Device** (user_id, device_id, push_token, last_synced_message_id).",
          "Messages flow over a persistent **WebSocket** rather than REST, because the server must push to the client. REST is still used for history, media upload and account actions.",
        ],
        code: {
          language: "text",
          content: `WebSocket frames (client → server)
  send     { clientMsgId, conversationId, body | mediaUrl }
  ack      { messageId }                 // "delivered" for this device
  read     { conversationId, upToMessageId }

WebSocket frames (server → client)
  sent     { clientMsgId, messageId, ts }   // server has persisted it
  message  { messageId, conversationId, senderId, body, ts }
  receipt  { messageId, userId, status: delivered | read }

REST
  GET  /conversations/{id}/messages?before={messageId}&limit=50
  POST /media/uploads  → presigned URL`,
        },
      },
      {
        heading: "4. Connections and routing",
        paragraphs: [
          "Each client holds one WebSocket to a **Chat Server** behind an L4 load balancer (L4 because connections live for hours and we don't want the LB parsing every frame). Chat servers are stateful only in the sense that they hold sockets; everything durable lives elsewhere.",
          "The hard question is: **when User A sends to User B, which of the 1,500 servers holds B's socket?** A **Session Registry** in Redis maps `user_id → {device_id: server_id}`. Servers write to it on connect and refresh it with a heartbeat every 30 seconds (TTL 60s), so a crashed server's entries expire on their own.",
        ],
        bullets: [
          "**Direct forwarding:** the Message Service looks up B's server in the registry and calls it over an internal RPC.",
          "**Pub/Sub alternative:** every chat server subscribes to a channel per connected user (or per server), and the Message Service publishes to it. Simpler fan-out, but one more hop and harder to reason about at 150M subscriptions.",
        ],
      },
      {
        heading: "5. Delivery guarantees, receipts and ordering",
        paragraphs: [
          "The rule: **persist first, then acknowledge, then deliver.** The sender's message is written to the message store before the server replies `sent`. Only then is it pushed to recipients. If anything fails after the write, the message is still safe and will be delivered on reconnect.",
          "Retries are inevitable on mobile networks, so every message carries a client-generated `clientMsgId`. The server dedupes on `(sender_id, clientMsgId)`, which turns at-least-once retries into exactly-once storage.",
        ],
        table: {
          headers: ["Tick", "Meaning", "Triggered by"],
          rows: [
            ["✓ Sent", "Server persisted the message", "Message Service write succeeded"],
            ["✓✓ Delivered", "At least one recipient device received it", "Recipient device sends `ack`"],
            ["✓✓ Read (blue)", "Recipient opened the conversation", "Recipient sends `read upToMessageId`"],
          ],
        },
        callout: {
          kind: "warning",
          text: "Don't rely on wall-clock timestamps from phones for ordering: device clocks drift. Order by a server-assigned, per-conversation monotonic message_id (e.g. a Snowflake ID or a per-conversation sequence).",
        },
      },
      {
        heading: "6. Storage model",
        paragraphs: [
          "Messages go to Cassandra with **partition key `conversation_id`** and **clustering key `message_id DESC`**. Loading a chat is then a single-partition range read: 'latest 50 messages in conversation X'. Very large group chats can be bucketed by month (`conversation_id, yyyymm`) so no partition grows without bound.",
          "Conversation metadata and membership (small, relational, rarely written) can live in a relational DB. Each device stores `last_synced_message_id` per conversation, so a phone that was offline for a week asks only for what it missed.",
        ],
      },
      {
        heading: "7. Offline users, push notifications and multi-device",
        paragraphs: [
          "If the registry has no live session for a recipient device, the Message Service enqueues a push job. A **Push Worker** sends it through **APNs** (iOS) or **FCM** (Android) with a short preview. When the user opens the app, the client reconnects and syncs from its last message_id; the push itself is only a wake-up signal, never the source of truth.",
          "With multiple devices, delivery fans out to **every device** of the recipient, and the sender's other devices also receive a copy so the conversation looks identical on phone and web.",
        ],
      },
      {
        heading: "8. Group chat and media",
        bullets: [
          "**Group fan-out on write:** for a 256-member group, the message is stored once (in the conversation partition) and delivered to each online member's server. Receipts in groups are aggregated ('read by 12') to avoid a storm of 256 receipt messages.",
          "**Media:** the client asks the Media Service for a presigned URL, uploads straight to object storage, then sends a normal message containing the `mediaUrl`. Recipients download through a CDN. Generate thumbnails asynchronously.",
          "**Presence:** derived from the session registry plus heartbeats. Only push presence changes to users who currently have that contact's chat open, otherwise one person coming online would notify hundreds of contacts.",
        ],
      },
    ],
    architecture: {
      caption: "Chat servers hold WebSockets; the Message Service persists first, then routes via the session registry. Offline devices get a push; media bypasses the chat path entirely.",
      nodes: [
        { id: "a", kind: "mobile", label: "User A (sender)", x: 0, y: 80 },
        { id: "b", kind: "mobile", label: "User B (recipient)", x: 0, y: 400 },
        { id: "lb", kind: "lb", label: "L4 Load Balancer", x: 240, y: 225 },
        { id: "ws1", kind: "websocket", label: "Chat Server 1", x: 500, y: 80 },
        { id: "ws2", kind: "websocket", label: "Chat Server 2", x: 500, y: 400 },
        { id: "msg", kind: "service", label: "Message Service", x: 800, y: 240 },
        { id: "db", kind: "nosql", label: "Messages (Cassandra)", x: 1080, y: 100 },
        { id: "reg", kind: "cache", label: "Session Registry", x: 1080, y: 240 },
        { id: "q", kind: "queue", label: "Push Queue", x: 1080, y: 400 },
        { id: "push", kind: "worker", label: "Push Worker", x: 1340, y: 400 },
        { id: "apns", kind: "external", label: "APNs / FCM", x: 1340, y: 540 },
        { id: "media", kind: "service", label: "Media Service", x: 800, y: -60 },
        { id: "s3", kind: "storage", label: "Media Storage", x: 1080, y: -60 },
      ],
      edges: [
        ["a", "lb", "WebSocket"],
        ["b", "lb", "WebSocket"],
        ["lb", "ws1"],
        ["lb", "ws2"],
        ["ws1", "msg", "send"],
        ["msg", "db", "1. persist"],
        ["msg", "reg", "2. where is B?"],
        ["msg", "ws2", "3. deliver"],
        ["msg", "q", "B offline"],
        ["q", "push"],
        ["push", "apns"],
        ["a", "media", "upload URL"],
        ["media", "s3", "presigned PUT"],
      ],
    },
    walkthrough: [
      { title: "Connect", detail: "Both phones open a WebSocket through the L4 load balancer. Each chat server records `user → server` in the Session Registry with a 60s TTL and refreshes it on every heartbeat." },
      { title: "Send", detail: "User A sends `{clientMsgId, conversationId, body}` over its socket to Chat Server 1, which forwards it to the Message Service." },
      { title: "Persist and acknowledge", detail: "The Message Service dedupes on `clientMsgId`, assigns a monotonic `message_id`, writes to Cassandra, and returns `sent` to A (one grey tick)." },
      { title: "Route", detail: "It looks up every device of User B in the Session Registry and finds Chat Server 2." },
      { title: "Deliver", detail: "Chat Server 2 pushes the message frame to B's phone. B's client replies with `ack`, which flows back to A as a `delivered` receipt (two ticks)." },
      { title: "Offline path", detail: "If B has no live session, the message is already safely stored; the service enqueues a push job and the Push Worker sends a notification via APNs/FCM." },
      { title: "Sync on reconnect", detail: "When B opens the app, the client sends its `last_synced_message_id` per conversation and pulls everything newer from Cassandra." },
      { title: "Media", detail: "For a photo, A first gets a presigned URL from the Media Service, uploads directly to object storage, then sends a normal message containing the media URL." },
    ],
    cases: [
      { scenario: "The sender's network drops right after sending", handling: "The client never got `sent`, so it retries with the same `clientMsgId`. The server dedupes and returns the original message_id: no duplicate message." },
      { scenario: "A chat server crashes with 100k live connections", handling: "Clients detect the dropped socket and reconnect (with jittered backoff) to other servers. Registry entries for the dead server expire within 60s, and missed messages are pulled during sync." },
      { scenario: "Recipient is offline for a week", handling: "Messages sit in Cassandra. Push notifications wake the device; on reconnect it syncs from its last message_id, paginating if there are thousands of messages." },
      { scenario: "Two members of a group send at the same instant", handling: "The Message Service assigns per-conversation monotonic IDs, so every member sees the same order even if arrival order at their devices differs." },
      { scenario: "User has a phone and a web session open", handling: "The registry stores every device. Delivery fans out to each, and each device acks independently; 'delivered' fires on the first ack." },
      { scenario: "Reconnect storm after a regional network outage", handling: "Millions of clients reconnecting at once can overload servers. Clients use exponential backoff with jitter, and the LB rate-limits new connections per server." },
      { scenario: "Huge group (thousands of members) becomes hot", handling: "Fan-out runs through a queue processed by workers rather than inline, receipts are aggregated, and the conversation partition is bucketed by time." },
      { scenario: "Stale registry entry points to the wrong server", handling: "The target server replies 'user not here', the Message Service deletes the stale entry and falls back to the push path. The message is never lost because it was persisted first." },
    ],
    tradeoffs: [
      { option: "WebSocket", pros: "Full duplex, low latency, one connection for messages, receipts and presence", cons: "Stateful servers, needs an L4 LB and careful reconnect handling" },
      { option: "Long polling", pros: "Works through every proxy; stateless HTTP servers", cons: "Higher latency and much more overhead per message at 1M messages/sec" },
      { option: "Direct routing via registry", pros: "One hop to the recipient's server; precise", cons: "Registry must be highly available and kept fresh" },
      { option: "Redis Pub/Sub per user", pros: "Simple fan-out, no explicit lookup", cons: "Fire-and-forget: a message published while the subscriber is reconnecting is lost unless it was persisted first" },
      { option: "Cassandra for messages", pros: "Massive write throughput, natural partition by conversation", cons: "No cross-partition transactions; secondary queries (search) need another system" },
    ],
    interviewQuestions: [
      { question: "How do you guarantee a message is never lost?", answer: "Persist before acknowledging. The client only marks a message sent after the server has written it to a replicated store, and it retries with the same clientMsgId until it gets that ack. Delivery to recipients is then retried from storage." },
      { question: "How do you find the server holding a user's connection?", answer: "A Session Registry in Redis maps user and device to server ID, written on connect and refreshed by heartbeats with a TTL so dead servers' entries expire automatically." },
      { question: "How do you keep messages in order?", answer: "Order within a conversation using a server-assigned monotonic ID (a Snowflake ID or per-conversation sequence), never client clocks. Clients sort by that ID and use it as the sync cursor." },
      { question: "Why Cassandra rather than PostgreSQL for messages?", answer: "Peak is about 1M append-only writes per second, always accessed by conversation. A wide-column store partitioned by conversation_id scales that horizontally; a single relational primary cannot." },
      { question: "How do read receipts work in a 200-person group?", answer: "Each device sends one read marker per conversation (up to message X), not per message. The server aggregates counts and only pushes the summary to the sender, keeping receipt traffic proportional to readers, not messages × members." },
    ],
    keyTakeaways: [
      "Persist first, acknowledge second, deliver third: that ordering is what makes delivery guaranteed.",
      "A session registry with heartbeats and TTLs solves 'which server holds this user?'.",
      "Dedupe retries with a client-generated message ID; order with a server-assigned one.",
      "Partition messages by conversation in a wide-column store for write-heavy scale.",
      "Push notifications are a wake-up signal; sync from the server is the source of truth.",
    ],
    challenges: [
      {
        id: "e2e-encryption",
        title: "End-to-end encryption",
        level: "Advanced",
        description: "Make message bodies unreadable to the server, Signal-protocol style, while keeping multi-device sync working.",
        requirements: [
          "Add a Key Distribution Service storing public identity keys and one-time pre-keys",
          "Show that the Message Service only stores ciphertext",
          "Explain how a newly added device gets access to future messages",
        ],
        hints: ["Each device has its own key pair; senders encrypt once per recipient device.", "History on a new device can be transferred device-to-device, not via the server."],
      },
      {
        id: "message-search",
        title: "Full-text message search",
        level: "Intermediate",
        description: "Let users search their chat history by keyword across all conversations, within 500ms.",
        requirements: [
          "Stream new messages from the Message Service into a search index",
          "Partition the index by user so a query touches one shard",
          "Enforce that results only include conversations the user belongs to",
        ],
        hints: ["Use a queue between the Message Service and the indexer so search can lag without blocking chat.", "Elasticsearch with routing by user_id keeps per-user queries on a single shard."],
      },
      {
        id: "typing-presence",
        title: "Typing indicators and presence at scale",
        level: "Intermediate",
        description: "Show 'typing…' and online status in real time without flooding the system with ephemeral events.",
        requirements: [
          "Add a Presence Service fed by connection heartbeats",
          "Typing events are ephemeral: never persisted, dropped if delivery fails",
          "Only deliver presence updates to users who currently have that chat open",
        ],
        hints: ["Throttle typing events to one per 3 seconds per conversation.", "Subscriptions to presence can be scoped to the currently open conversation."],
      },
      {
        id: "group-calls-broadcast",
        title: "Broadcast channels with 1M subscribers",
        level: "Advanced",
        description: "Add one-to-many channels (like Telegram channels) where a single post must reach a million subscribers within a minute.",
        requirements: [
          "Store the post once, not once per subscriber",
          "Fan out through a queue to worker pools rather than inline",
          "Online subscribers get a push over WebSocket; offline ones read on open",
          "Explain how you avoid a push-notification storm",
        ],
        hints: ["Pull on open (fan-out on read) for most subscribers; push only to those online.", "Batch notifications and spread them over time."],
      },
    ],
  },
  {
    id: "flash-sale",
    category: "problems",
    title: "Design a Flash Sale (Shopee 11.11 / Ticketmaster)",
    summary:
      "Sell 10,000 heavily discounted items to 2 million people who all click 'Buy' at midnight: absorb a 1M RPS spike, never oversell, keep bots out and keep the rest of the store alive.",
    level: "Advanced",
    minutes: 30,
    lesson: [
      {
        heading: "1. Clarify the requirements",
        paragraphs: [
          "A flash sale is a **contention** problem disguised as a scaling problem. Demand exceeds supply by 100–1000×, so the system's real job is to say 'no' quickly and fairly to almost everyone, and 'yes' exactly as many times as there are items.",
        ],
        bullets: [
          "**Functional:** browse the sale page; at start time, attempt to buy (max 1 per user); a successful attempt reserves the item for 10 minutes while the user pays; unpaid reservations go back into stock; users see clear results ('you got it' / 'sold out').",
          "**Non-functional:** **zero overselling** (the hard constraint); survive ~1M RPS at the start; respond within 1–2 seconds even when the answer is 'sold out'; fairness (first come, first served, roughly); the normal store must not go down with the sale.",
          "**Out of scope:** the general product catalog, shipping, refunds.",
        ],
      },
      {
        heading: "2. Back-of-the-envelope estimates",
        table: {
          headers: ["Quantity", "Assumption", "Result"],
          rows: [
            ["Users at start", "2M users, most click within 10s", "Peak ≈ 1M requests/sec for a few seconds"],
            ["Inventory", "10,000 units across 50 SKUs", "99.5% of buy attempts must fail fast"],
            ["Successful orders", "10,000 over ~1 minute", "≈ 170 order writes/sec: easy for one DB"],
            ["Page views", "Product page refreshed every few seconds", "Millions of reads/sec: must be static + CDN"],
          ],
        },
        callout: {
          kind: "tip",
          text: "Point out the asymmetry: 1M RPS arrives, but only ~170 writes/sec ever need to reach the database. The whole design is a funnel that sheds the other 99.98% as early and cheaply as possible.",
        },
      },
      {
        heading: "3. Core entities and API",
        paragraphs: [
          "Entities: **SaleEvent** (id, start_at, end_at), **SaleItem** (sku, sale_price, total_stock), **Reservation** (id, user_id, sku, expires_at, status: reserved | paid | expired), **Order**.",
        ],
        code: {
          language: "http",
          content: `GET  /sales/{saleId}              → static page via CDN (prices, countdown)
GET  /sales/{saleId}/stock        → approximate remaining stock (cached 1s)
POST /sales/{saleId}/queue        → join waiting room, returns queue ticket
POST /sales/{saleId}/buy          header: Admission-Token
  202 → { reservationId, expiresAt }   // reserved, go pay
  409 → sold out | already purchased
POST /reservations/{id}/pay       → hands off to the payment system`,
        },
      },
      {
        heading: "4. The traffic funnel",
        paragraphs: ["Each layer exists to stop traffic before it reaches the next, more expensive layer:"],
        bullets: [
          "**CDN:** the sale page, images, and even the countdown are static. The 'Buy' button is enabled client-side at start time using server time fetched in advance.",
          "**Gateway + WAF + bot detection:** per-user and per-IP rate limits (e.g. 1 buy attempt/sec), device fingerprinting, CAPTCHA for suspicious scores. Bots are often more than half of the traffic.",
          "**Waiting room:** instead of letting 1M requests hit the sale service, users get a queue position and are admitted at a controlled rate (say 20k/sec). Admission is a signed, short-lived token.",
          "**Inventory check in Redis:** the admitted request does an atomic decrement in memory. Once stock hits zero, every later request is rejected in microseconds, and the waiting room can tell everyone still queued that it's sold out.",
          "**Order queue:** only winners reach the queue, and workers write to the database at a pace it can handle.",
        ],
      },
      {
        heading: "5. Never oversell: atomic inventory",
        paragraphs: [
          "The classic bug is read-then-write: two requests both read `stock = 1`, both decrement, and you've sold 2 units. The fix is to make check-and-decrement a **single atomic operation**.",
          "In Redis, a short Lua script runs atomically (Redis is single-threaded per shard): it checks that the user hasn't bought already, checks stock > 0, decrements, and records the reservation, all in one step.",
        ],
        code: {
          language: "lua",
          content: `-- KEYS[1] = stock:{sku}   KEYS[2] = buyers:{sku}
-- ARGV[1] = userId
if redis.call('SISMEMBER', KEYS[2], ARGV[1]) == 1 then
  return -2            -- already bought
end
local stock = tonumber(redis.call('GET', KEYS[1]))
if stock <= 0 then
  return -1            -- sold out
end
redis.call('DECR', KEYS[1])
redis.call('SADD', KEYS[2], ARGV[1])
return stock - 1       -- remaining`,
        },
        callout: {
          kind: "warning",
          text: "Redis is the fast gate, but the database is the source of truth. The DB enforces the same invariant with a conditional update (`UPDATE stock SET qty = qty - 1 WHERE sku = ? AND qty > 0`) and a unique constraint on (user_id, sale_id), so even a Redis failover can't produce oversells.",
        },
      },
      {
        heading: "6. Reservations and expiry",
        paragraphs: [
          "A successful buy is a **reservation**, not a sale. The user has 10 minutes to pay. A **Reservation Expiry** job (or delayed messages) finds reservations past `expires_at` that are still unpaid, marks them expired, and returns the unit to stock with `INCR` in Redis and a matching DB update. Released units let people still in the waiting room have another chance.",
          "Payment success arrives as a webhook from the payment system; it flips the reservation to paid in a transaction that checks it hasn't already expired.",
        ],
      },
      {
        heading: "7. Hot keys and isolation",
        bullets: [
          "**Hot key:** 1M requests on `stock:iphone` all land on one Redis shard. The waiting room limits the rate, and you can split stock into N sub-buckets (`stock:iphone:0..9`, 1,000 each) on different shards, picking a bucket at random.",
          "**Isolation:** run the sale on dedicated service instances, Redis cluster and queue, so a meltdown can't take down normal browsing and checkout. Pre-scale everything before midnight; autoscaling is too slow for a 10-second spike.",
          "**Load test** with recorded traffic shapes weeks ahead. Flash sales fail at the parts nobody tested.",
        ],
      },
    ],
    architecture: {
      caption: "A funnel: the CDN serves the page, the gateway sheds bots, the waiting room meters admission, Redis decides winners atomically, and a queue protects the database.",
      nodes: [
        { id: "c", kind: "mobile", label: "Shoppers (2M)", x: 0, y: 250 },
        { id: "cdn", kind: "cdn", label: "CDN", x: 280, y: 80 },
        { id: "gw", kind: "gateway", label: "Gateway + WAF", x: 260, y: 250 },
        { id: "bot", kind: "external", label: "Bot Detection", x: 260, y: 420 },
        { id: "wr", kind: "service", label: "Waiting Room", x: 540, y: 250 },
        { id: "tok", kind: "cache", label: "Queue Positions", x: 540, y: 420 },
        { id: "sale", kind: "service", label: "Flash Sale Service", x: 820, y: 250 },
        { id: "inv", kind: "cache", label: "Redis Stock (Lua)", x: 820, y: 80 },
        { id: "oq", kind: "queue", label: "Order Queue", x: 820, y: 420 },
        { id: "ow", kind: "worker", label: "Order Worker", x: 1100, y: 420 },
        { id: "db", kind: "sql", label: "Orders + Stock DB", x: 1105, y: 250 },
        { id: "pay", kind: "external", label: "Payment System", x: 1100, y: 80 },
        { id: "exp", kind: "scheduler", label: "Reservation Expiry", x: 1380, y: 250 },
      ],
      edges: [
        ["c", "cdn", "sale page"],
        ["c", "gw", "POST /buy"],
        ["gw", "bot", "risk score"],
        ["gw", "wr"],
        ["wr", "tok", "position"],
        ["wr", "sale", "admitted"],
        ["sale", "inv", "atomic reserve"],
        ["sale", "oq", "winners only"],
        ["oq", "ow"],
        ["ow", "db", "INSERT order"],
        ["sale", "pay", "checkout"],
        ["exp", "db", "find expired"],
        ["exp", "inv", "release stock"],
      ],
    },
    walkthrough: [
      { title: "Before midnight", detail: "Shoppers load the sale page from the CDN. Stock counts are loaded into Redis and the sale services are pre-scaled. The page shows a countdown based on server time." },
      { title: "The click", detail: "At 00:00 the Buy button sends `POST /buy` to the gateway, which applies per-user/IP rate limits and asks Bot Detection for a risk score; suspicious requests get a CAPTCHA or are dropped." },
      { title: "Waiting room", detail: "Legitimate requests get a queue position. The waiting room admits users at a fixed rate (e.g. 20k/sec) by issuing short-lived signed admission tokens." },
      { title: "Atomic reservation", detail: "An admitted request runs the Lua script in Redis: already bought? stock > 0? decrement and record the buyer, all atomically. Losers get 'sold out' in milliseconds." },
      { title: "Durable order", detail: "Winners get a reservation ID immediately; the reservation is pushed to the order queue and an Order Worker writes it to the database with a conditional stock update." },
      { title: "Payment", detail: "The user pays within 10 minutes through the payment system. Its webhook marks the reservation as paid." },
      { title: "Expiry and release", detail: "The expiry job finds unpaid reservations past their deadline, marks them expired and increments Redis stock, so people still waiting get another chance." },
    ],
    cases: [
      { scenario: "Two requests try to buy the last unit at the same moment", handling: "The Lua script runs atomically on the Redis shard, so exactly one sees stock = 1 and decrements it; the other sees 0 and gets 'sold out'." },
      { scenario: "Redis primary fails over mid-sale and loses the last second of writes", handling: "Redis could briefly show more stock than really exists. The DB's conditional update (`qty > 0`) and unique (user, sale) constraint reject the extra orders, and those users are told the item sold out." },
      { scenario: "A user double-clicks or the app retries", handling: "The buyers set in the Lua script and the DB unique constraint make the second attempt return 'already purchased' with the existing reservation." },
      { scenario: "Bots fire thousands of requests per second", handling: "Rate limits per user, IP and device, risk scoring, CAPTCHA and requiring a logged-in account created before the sale announcement." },
      { scenario: "Users reserve but never pay", handling: "Reservations expire after 10 minutes; the expiry job returns units to stock and notifies the waiting room so more users can be admitted." },
      { scenario: "Order queue consumers fall behind", handling: "Users already have a reservation ID, so the experience is unaffected; the queue simply drains over a few extra seconds. Monitor consumer lag." },
      { scenario: "Payment webhook arrives after the reservation expired", handling: "The paid transition checks status; if already expired and the stock resold, the payment is automatically refunded and the user notified." },
      { scenario: "One SKU's stock key becomes a hot shard", handling: "Split stock into sub-buckets on different shards and rely on the waiting room to cap the rate hitting any single key." },
    ],
    tradeoffs: [
      { option: "Redis atomic counter", pros: "Microsecond decisions; handles tens of thousands of attempts/sec per shard", cons: "Not the durable source of truth; must be reconciled with the DB" },
      { option: "DB row lock (SELECT … FOR UPDATE)", pros: "Simple and strictly correct", cons: "Serialises every attempt on one row; collapses at a few thousand RPS" },
      { option: "Waiting room", pros: "Predictable load, fairness, great UX under overload", cons: "Extra component and latency; users dislike queues if the wait is unclear" },
      { option: "Reserve then pay vs pay then reserve", pros: "Reserving first gives users a clear 'you got it' and avoids charging people who lose", cons: "Requires expiry handling and stock release" },
    ],
    interviewQuestions: [
      { question: "How do you guarantee no overselling?", answer: "Make check-and-decrement atomic: a Redis Lua script as the fast gate, and a conditional UPDATE with qty > 0 plus a unique (user, sale) constraint in the database as the final guard." },
      { question: "How do you handle 1M RPS when the DB can do 5k writes/sec?", answer: "Shed load in layers: static page on CDN, rate limiting and bot filtering at the gateway, a waiting room that meters admissions, an in-memory stock check that rejects losers instantly, and a queue so only winners are written, at about 170 writes/sec." },
      { question: "Why not just autoscale?", answer: "The spike lasts seconds and autoscaling takes minutes. You pre-provision for the known start time and use admission control to cap load regardless." },
      { question: "What happens to stock from unpaid reservations?", answer: "Reservations carry an expiry; a scheduled job or delayed message marks them expired and increments stock in both Redis and the DB, then the waiting room admits more users." },
      { question: "How do you keep the rest of the store healthy?", answer: "Isolate the sale on dedicated infrastructure (services, Redis, queues), apply bulkheads and timeouts, and make the sale page static so browsing load never touches core services." },
    ],
    keyTakeaways: [
      "Design a funnel: reject as early and as cheaply as possible.",
      "Atomic check-and-decrement in memory, with the database as the final guard.",
      "A waiting room turns an uncontrolled spike into a steady, fair stream.",
      "Reservation with expiry, then payment; always release unpaid stock.",
      "Isolate and pre-scale for the known start time; load test the real shape.",
    ],
    challenges: [
      {
        id: "seat-selection",
        title: "Assigned-seat ticketing",
        level: "Advanced",
        description: "Turn the sale into a concert with 50,000 specific seats: users pick seats on a map, and two users must never get the same seat.",
        requirements: [
          "Per-seat holds with a TTL instead of a single stock counter",
          "A seat map service that shows near-real-time availability",
          "Handle a user holding several seats atomically (all or nothing)",
        ],
        hints: ["Redis `SET seat:{id} user NX PX 600000` per seat; a Lua script can hold several seats at once.", "Push availability changes to open seat maps via WebSocket or SSE, throttled."],
      },
      {
        id: "lottery-mode",
        title: "Lottery (raffle) mode",
        level: "Intermediate",
        description: "Replace first-come-first-served with a fair raffle: users register during a 1-hour window, then winners are drawn.",
        requirements: [
          "Registration endpoint with one entry per verified user",
          "A batch job draws winners reproducibly and auditable",
          "Notify winners and give them a payment window; redraw for unclaimed slots",
        ],
        hints: ["A random shuffle with a published seed makes the draw auditable.", "Registration is a simple write workload: no hot counter."],
      },
      {
        id: "live-stock-ui",
        title: "Live 'remaining stock' and queue position",
        level: "Intermediate",
        description: "Show every waiting user their queue position and a live stock bar without adding read load to Redis stock keys.",
        requirements: [
          "Publish stock snapshots once per second rather than per request",
          "Fan out updates through SSE/WebSocket servers or a CDN-cached endpoint",
          "Queue position estimates that stay accurate as people leave",
        ],
        hints: ["A 1-second cached JSON on the CDN is often enough.", "Position can be computed from the admitted counter minus the user's ticket number."],
      },
      {
        id: "multi-warehouse",
        title: "Stock split across warehouses",
        level: "Advanced",
        description: "The 10,000 units sit in 5 warehouses; allocate each order to the warehouse nearest the buyer while still never overselling overall.",
        requirements: [
          "Per-warehouse stock counters plus a global view",
          "Allocation logic that falls back to another warehouse when the nearest is empty",
          "Keep allocation atomic so a unit can't be allocated twice",
        ],
        hints: ["One Lua script can try warehouses in preference order on the same shard by using a hash tag.", "Rebalancing between warehouses can happen after the sale."],
      },
    ],
  },
  {
    id: "payment-system",
    category: "problems",
    title: "Design a Payment System (Stripe / PayPal)",
    summary:
      "Move money correctly: idempotent APIs, a double-entry ledger, an explicit payment state machine, webhooks and polling for external processors, and daily reconciliation so the books always balance.",
    level: "Advanced",
    minutes: 35,
    lesson: [
      {
        heading: "1. Clarify the requirements",
        paragraphs: [
          "In payments, **correctness beats everything**. A slow payment is an annoyance; a double charge or a lost payment is a support ticket, a refund, a chargeback and possibly a regulator. Make that priority explicit.",
        ],
        bullets: [
          "**Functional:** merchants create payments (charge a card or wallet); refunds (full and partial); payment status queries; merchants are notified of outcomes via webhooks; payouts to merchant bank accounts.",
          "**Non-functional:** **exactly-once effects** (never charge twice for one intent), strong consistency for balances, full auditability (every cent traceable), high availability for the payment API, PCI-DSS scope minimised.",
          "**Scale:** ~10M payments/day ≈ 115/sec average, ~1,000/sec peak. Modest throughput; the difficulty is correctness, not volume.",
        ],
      },
      {
        heading: "2. Key building blocks",
        table: {
          headers: ["Component", "Responsibility"],
          rows: [
            ["Payment Service", "Owns the payment state machine and orchestrates calls"],
            ["Idempotency store", "Remembers each request key and its final response"],
            ["Ledger", "Append-only, double-entry record of every money movement"],
            ["PSP (Payment Service Provider)", "External processor that talks to card networks and banks (e.g. Adyen, a card acquirer)"],
            ["Webhook handler", "Receives asynchronous results from the PSP"],
            ["Reconciliation job", "Compares our ledger with the PSP's settlement files daily"],
          ],
        },
        callout: {
          kind: "tip",
          text: "Never store raw card numbers. Card data is tokenised by the PSP (or a vault) on the client side; your system only handles tokens, which keeps most services out of PCI scope.",
        },
      },
      {
        heading: "3. API and idempotency",
        paragraphs: [
          "Networks time out. A merchant that doesn't get a response will retry, and without protection a retry is a second charge. Every mutating request carries an **Idempotency-Key** chosen by the client (usually a UUID per payment attempt).",
          "The server stores `(merchant_id, idempotency_key) → request hash, status, response` with a unique constraint. A repeat with the same key returns the stored response; a repeat while the first is still in flight returns 409 'in progress'; a repeat with a different body is rejected.",
        ],
        code: {
          language: "http",
          content: `POST /v1/payments
  Idempotency-Key: 3f6c1e0a-6b1d-4b8a-9c2e-1f2a0d9e7b11
  body: { "amount": 4999, "currency": "USD", "source": "tok_visa_…", "orderId": "A-1029" }
  201 → { "id": "pay_123", "status": "pending" }

POST /v1/payments/pay_123/refunds   Idempotency-Key: …   { "amount": 1000 }
GET  /v1/payments/pay_123            → { "status": "succeeded", … }`,
        },
      },
      {
        heading: "4. The payment state machine",
        paragraphs: [
          "Model every payment as an explicit state machine and only allow legal transitions. Persist each transition before acting on it, so a crash at any point can be resumed by looking at the last state.",
        ],
        table: {
          headers: ["From", "To", "Trigger"],
          rows: [
            ["created", "processing", "Payment Service sends the authorise request to the PSP"],
            ["processing", "succeeded", "PSP response or webhook confirms capture"],
            ["processing", "failed", "PSP declines (insufficient funds, fraud)"],
            ["processing", "unknown", "PSP call timed out: we don't know yet"],
            ["unknown", "succeeded / failed", "Webhook arrives or status poll resolves it"],
            ["succeeded", "refunded / partially_refunded", "Refund completed"],
          ],
        },
        callout: {
          kind: "warning",
          text: "A timeout is not a failure. If the PSP timed out, the customer may have been charged. Mark the payment 'unknown' and resolve it via webhook or status polling; never blindly retry with a new PSP request.",
        },
      },
      {
        heading: "5. Double-entry ledger",
        paragraphs: [
          "The ledger is the source of truth for money. Every movement is recorded as **two or more entries that sum to zero**: a debit on one account and a credit on another. Entries are append-only; mistakes are fixed with new reversing entries, never updates.",
          "Balances are derived from entries (or from a balance table updated in the same transaction). This makes the books auditable: at any moment, the sum of all accounts is zero, and any discrepancy is immediately visible.",
        ],
        code: {
          language: "text",
          content: `Payment pay_123: customer pays $49.99, platform fee $1.50
  txn_id   account                  debit    credit
  t_88     customer_funds_pending   49.99
  t_88     merchant_balance                  48.49
  t_88     platform_fee_revenue               1.50
                                    -----    -----
                                    49.99    49.99   ✓ balances`,
        },
      },
      {
        heading: "6. Talking to the PSP: webhooks, polling, retries",
        bullets: [
          "**Outbound:** pass our payment ID as the PSP's idempotency key, so even our own retries can never create two charges at the PSP.",
          "**Webhooks:** the PSP calls our webhook handler with results. Verify signatures, dedupe by event ID (webhooks are delivered at least once and out of order), and apply only legal state transitions.",
          "**Polling:** a job queries the PSP for any payment stuck in `processing`/`unknown` longer than a few minutes, in case a webhook was lost.",
          "**Retries:** only retry transient errors, with exponential backoff, and always with the same idempotency key.",
        ],
      },
      {
        heading: "7. Exactly-once effects and the outbox",
        paragraphs: [
          "'Exactly-once delivery' doesn't exist in distributed systems, but **exactly-once effects** do: at-least-once delivery plus idempotent processing. The **transactional outbox** pattern makes state changes and events consistent: in the same DB transaction that updates the payment and writes ledger entries, insert a row into an `outbox` table. A relay publishes outbox rows to the event queue; consumers (merchant webhooks, emails, analytics) dedupe by event ID.",
        ],
      },
      {
        heading: "8. Reconciliation",
        paragraphs: [
          "Every day the PSP and banks send **settlement files** listing what actually moved. A **Reconciliation Job** matches each line against our ledger. Mismatches (a charge we think failed but the bank settled, a missing refund, fee differences) go to a review queue, and are fixed with adjusting ledger entries. Reconciliation is how payment companies catch the bugs that every other safeguard missed.",
        ],
      },
    ],
    architecture: {
      caption: "The Payment Service owns the state machine and writes to an append-only ledger. PSP results arrive via webhooks; an outbox drives merchant notifications; reconciliation checks everything daily.",
      nodes: [
        { id: "client", kind: "client", label: "Merchant Checkout", x: 0, y: 240 },
        { id: "gw", kind: "gateway", label: "API Gateway", x: 260, y: 240 },
        { id: "idem", kind: "sql", label: "Idempotency Store", x: 265, y: 420 },
        { id: "pay", kind: "service", label: "Payment Service", x: 540, y: 240 },
        { id: "risk", kind: "service", label: "Risk / Fraud Check", x: 540, y: 420 },
        { id: "psp", kind: "external", label: "PSP / Card Network", x: 540, y: 60 },
        { id: "wh", kind: "service", label: "Webhook Handler", x: 820, y: 60 },
        { id: "ledger", kind: "sql", label: "Ledger (double-entry)", x: 820, y: 240 },
        { id: "outbox", kind: "queue", label: "Payment Events", x: 820, y: 420 },
        { id: "notify", kind: "worker", label: "Merchant Notifier", x: 1100, y: 420 },
        { id: "recon", kind: "scheduler", label: "Reconciliation Job", x: 1100, y: 240 },
        { id: "settle", kind: "storage", label: "Settlement Files", x: 1100, y: 60 },
      ],
      edges: [
        ["client", "gw", "POST /payments"],
        ["gw", "idem", "check key"],
        ["gw", "pay"],
        ["pay", "risk", "score"],
        ["pay", "psp", "authorize"],
        ["pay", "ledger", "append entries"],
        ["psp", "wh", "webhook"],
        ["wh", "ledger", "update state"],
        ["ledger", "outbox", "outbox relay"],
        ["outbox", "notify"],
        ["recon", "ledger", "compare"],
        ["recon", "settle", "daily files"],
      ],
    },
    walkthrough: [
      { title: "Request with idempotency key", detail: "The merchant sends `POST /payments` with an Idempotency-Key. The gateway checks the idempotency store: a completed key returns the saved response, an in-flight key returns 409." },
      { title: "Create and score", detail: "The Payment Service records the payment as `created`, then asks Risk for a fraud score. High-risk payments are declined or sent to 3-D Secure." },
      { title: "Authorise with the PSP", detail: "It moves the payment to `processing` and calls the PSP, passing its own payment ID as the PSP idempotency key." },
      { title: "Handle the response", detail: "On success or decline, the state transitions accordingly. On timeout, the payment goes to `unknown`, never `failed`." },
      { title: "Webhook confirmation", detail: "The PSP's webhook arrives at the Webhook Handler, which verifies the signature, dedupes on event ID and applies the transition." },
      { title: "Ledger and outbox", detail: "In a single DB transaction the service writes the balanced ledger entries, updates the payment state and inserts an outbox event." },
      { title: "Notify the merchant", detail: "The outbox relay publishes the event; the Merchant Notifier delivers a signed webhook to the merchant with retries and backoff." },
      { title: "Reconcile", detail: "Nightly, the Reconciliation Job matches every settlement-file line against the ledger and flags mismatches for review and correcting entries." },
    ],
    cases: [
      { scenario: "Merchant retries after a network timeout", handling: "Same Idempotency-Key, so the stored response is returned. No second charge." },
      { scenario: "PSP call times out", handling: "Payment is marked `unknown`. A webhook or the status-polling job resolves it; we never issue a fresh charge for the same intent." },
      { scenario: "Webhook delivered twice, or out of order", handling: "Dedupe by PSP event ID; the state machine ignores transitions that are illegal from the current state (e.g. 'processing' after 'succeeded')." },
      { scenario: "Webhook never arrives", handling: "A polling job queries the PSP for payments stuck in processing/unknown for more than ~5 minutes." },
      { scenario: "Service crashes after charging but before writing the ledger", handling: "The payment is stuck in `processing`; recovery (webhook or poll) finds the PSP outcome and completes the ledger transaction. Reconciliation is the final safety net." },
      { scenario: "Partial refund larger than the remaining amount", handling: "The refund is validated inside the same transaction that reads refunded-so-far; over-refunds are rejected." },
      { scenario: "Settlement file disagrees with the ledger", handling: "Reconciliation creates a discrepancy record; finance reviews it and posts adjusting entries. Ledger rows are never edited." },
      { scenario: "Currency conversion", handling: "Store amounts as integers in minor units with an explicit currency; record FX rates and conversion as separate ledger entries." },
    ],
    tradeoffs: [
      { option: "Synchronous charge response", pros: "Simple UX: the checkout knows immediately", cons: "Timeouts leave ambiguity; must still handle unknown states" },
      { option: "Asynchronous (webhook-driven)", pros: "Robust to slow PSPs and 3-D Secure flows", cons: "More states and more complex client handling" },
      { option: "Relational DB for the ledger", pros: "ACID transactions across entries; easy auditing with SQL", cons: "Vertical limits; sharding by account needs care for cross-account transfers" },
      { option: "Outbox pattern vs dual writes", pros: "Outbox keeps DB state and events consistent", cons: "Extra relay process and table to manage" },
    ],
    interviewQuestions: [
      { question: "How do you prevent double charging?", answer: "Idempotency keys at our API (unique constraint, stored response), our payment ID passed as the PSP's idempotency key, and a state machine that never creates a second PSP charge for the same payment." },
      { question: "What do you do when the PSP times out?", answer: "Treat it as unknown, not failed. Persist that state, wait for the webhook, and poll the PSP's status API if it doesn't arrive. Retry only with the same idempotency key." },
      { question: "Why double-entry accounting?", answer: "Every movement debits one account and credits another, so the total is always zero. It makes errors detectable, gives a full audit trail, and corrections are new entries instead of edits." },
      { question: "How do you notify merchants reliably?", answer: "Write an outbox row in the same transaction as the state change, relay it to a queue, and deliver signed webhooks with retries and exponential backoff; merchants dedupe by event ID." },
      { question: "What is reconciliation and why is it needed?", answer: "Daily matching of our ledger against PSP and bank settlement files. It catches lost webhooks, bugs and fee differences that every real-time safeguard can miss." },
    ],
    keyTakeaways: [
      "Correctness first: idempotency keys on every mutating request.",
      "An explicit state machine, with 'unknown' as a first-class state for timeouts.",
      "An append-only double-entry ledger is the source of truth for money.",
      "At-least-once delivery + idempotent consumers = exactly-once effects.",
      "Reconciliation is the safety net that catches everything else.",
    ],
    challenges: [
      {
        id: "merchant-payouts",
        title: "Merchant payouts",
        level: "Intermediate",
        description: "Pay merchants their balance daily to their bank account, minus fees and reserves, with full traceability.",
        requirements: [
          "A Payout Scheduler that computes payable balances from the ledger",
          "Ledger entries for payouts (merchant_balance → bank_in_transit)",
          "Integration with a bank transfer API, including failures and returns",
        ],
        hints: ["Payouts are just another state machine: scheduled → sent → paid | failed.", "Hold back a rolling reserve for risky merchants."],
      },
      {
        id: "digital-wallet",
        title: "Stored-value wallet",
        level: "Advanced",
        description: "Let users keep a balance and pay each other instantly (P2P), like PayPal or a mobile wallet.",
        requirements: [
          "Wallet accounts in the ledger with no overdrafts allowed",
          "Atomic P2P transfer between two wallets",
          "Top-up from a card via the existing PSP flow",
          "Explain how you shard wallets while keeping transfers atomic",
        ],
        hints: ["A transfer is one ledger transaction: debit A, credit B, with a balance check.", "Cross-shard transfers can use a saga with a pending 'in transit' account."],
      },
      {
        id: "multi-psp-routing",
        title: "Multi-PSP routing and failover",
        level: "Advanced",
        description: "Integrate two PSPs and route each payment to the cheapest or healthiest one, failing over when a PSP is degraded.",
        requirements: [
          "A routing service using cost, success rate and health",
          "Circuit breaker per PSP",
          "Guarantee a payment is never attempted at two PSPs at once",
        ],
        hints: ["Store the chosen PSP on the payment before calling it.", "Only fail over after the first PSP has definitively declined or been confirmed not to have charged."],
      },
      {
        id: "subscriptions",
        title: "Recurring subscriptions",
        level: "Intermediate",
        description: "Charge customers monthly with automatic retries for failed cards (dunning).",
        requirements: [
          "A Billing Scheduler that creates payments on each renewal date",
          "Retry schedule for declined renewals (e.g. day 1, 3, 7) and cancellation after the last",
          "Idempotency so one renewal period is never charged twice",
        ],
        hints: ["Use (subscription_id, period) as the idempotency key.", "Notify customers before retries and when the card is about to expire."],
      },
    ],
  },
];
