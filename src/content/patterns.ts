import type { Topic } from "./types";

export const patternTopics: Topic[] = [
  {
    id: "real-time-updates",
    category: "patterns",
    title: "Real-time Updates",
    summary:
      "Push events to millions of connected clients within a second: choose between polling, long polling, SSE and WebSockets, then solve the real problem, which is routing a message to the one server holding the user's connection.",
    level: "Intermediate",
    minutes: 22,
    lesson: [
      {
        heading: "1. Where the problem shows up",
        paragraphs: [
          "Chat messages, live sports scores, order status (\"your driver is 2 minutes away\"), collaborative cursors, stock tickers and notification badges all need the server to tell the client something **without the client asking first**. HTTP is request/response, so we need a technique that fakes or replaces server push.",
          "A real-time feature has two halves, and interviewers care about both: **client ↔ server transport** (how bytes reach the device) and **server-side fan-out** (how an event produced by one service finds the gateway server holding the recipient's connection).",
        ],
      },
      {
        heading: "2. Transport options",
        table: {
          headers: ["Technique", "How it works", "Latency", "Best for"],
          rows: [
            ["Short polling", "Client calls GET every N seconds", "Up to N seconds", "Low-frequency updates, simplest possible MVP"],
            ["Long polling", "Server holds the request open until data arrives or ~30s timeout", "Near real-time", "Infrequent events where WebSockets are blocked"],
            ["Server-Sent Events (SSE)", "One long HTTP response streaming text events; browser auto-reconnects", "Real-time", "Server → client only: notifications, feeds, dashboards"],
            ["WebSocket", "Upgraded TCP connection, full duplex frames", "Real-time", "Bidirectional: chat, games, collaborative editing"],
            ["WebRTC", "Peer-to-peer media/data channels", "Lowest", "Audio/video calls; needs signalling + TURN servers"],
          ],
        },
        callout: {
          kind: "tip",
          text: "Pick the simplest transport that meets the latency requirement. If updates only flow server → client, SSE is often a better answer than WebSockets: it is plain HTTP, works through proxies, and reconnects for free.",
        },
      },
      {
        heading: "3. The cost of holding connections",
        paragraphs: [
          "A persistent connection is cheap in bandwidth but expensive in **state**. Each open socket uses a file descriptor and some memory (roughly 10–50 KB with buffers). A tuned gateway server holds about **50,000–100,000 concurrent connections**, so 5M online users need around 50–100 gateway instances.",
          "Use an **L4 load balancer** (or an L7 one that supports upgrades and long idle timeouts) in front of the gateways. Connections are long-lived, so load balancing happens at connect time; when you add servers, existing connections do not move until clients reconnect.",
        ],
        bullets: [
          "Send application-level **heartbeats** (ping every 25–30s) so idle NAT/proxy timeouts do not silently kill connections.",
          "Reconnect with **exponential backoff plus jitter**, otherwise a gateway restart causes a thundering herd of 100k simultaneous reconnects.",
          "Drain gateways gracefully on deploy: stop accepting new connections, then close existing ones in batches.",
        ],
      },
      {
        heading: "4. Server-side routing: who holds user X's connection?",
        paragraphs: [
          "The Notification Service that decides \"user 42 has a new message\" has no idea which of 80 gateway servers user 42 is connected to. There are three standard solutions:",
        ],
        bullets: [
          "**Pub/Sub per user (or per topic):** each gateway subscribes to Redis channels for the users it currently holds (`user:42`). Publishers just `PUBLISH user:42 payload`; only the right gateway receives it. Simple and scales to millions of channels on Redis Cluster.",
          "**Connection registry:** gateways write `user:42 → gateway-17` into Redis on connect; publishers look up the gateway and call it directly (RPC). One fewer hop, but you must handle stale entries when a gateway dies.",
          "**Consistent hashing:** route users to gateways deterministically by `hash(user_id)`. Publishers compute the target without any lookup, but rebalancing on scale-out forces reconnects.",
        ],
        callout: {
          kind: "warning",
          text: "Redis Pub/Sub is fire-and-forget: if the subscriber is down, the message is lost. Real-time delivery is therefore a best-effort fast path. The durable copy must live in a database (or a stream like Kafka) so clients can catch up after reconnecting.",
        },
      },
      {
        heading: "5. Catch-up and ordering",
        paragraphs: [
          "Clients disconnect constantly (tunnels, app backgrounding, Wi-Fi to 4G handoffs). Every message gets a **monotonically increasing sequence number per conversation or per user**. On reconnect the client sends its last seen sequence (`since=1832`) to a normal REST History API and receives everything it missed, then resumes the live stream.",
          "This also fixes duplicates and reordering: the client drops anything with a sequence it has already rendered and sorts by sequence, not by arrival time.",
        ],
        code: {
          language: "http",
          content: `GET /users/42/events?since=1832&limit=200
200 → { "events": [ { "seq": 1833, "type": "message", ... }, ... ], "hasMore": false }`,
        },
      },
      {
        heading: "6. Presence (online / last seen)",
        paragraphs: [
          "Presence is a high-write, low-value signal: never store it in your primary database. Gateways write a key with a TTL on every heartbeat: `SET presence:42 gateway-17 EX 60`. If the key exists, the user is online; if the heartbeat stops, the key expires automatically.",
          "For large friend lists, do not fan out every presence change to every friend. Fetch presence lazily when a chat is opened, and push changes only to users currently viewing that contact.",
        ],
      },
      {
        heading: "7. When the user is offline",
        paragraphs: [
          "If presence says the user is offline (or the publish reaches no subscriber), fall back to **mobile push** (APNs for iOS, FCM for Android) or email. Push providers are rate-limited and best-effort too, so they only carry a short alert; the app fetches the real content from the History API when opened.",
        ],
      },
    ],
    architecture: {
      caption:
        "Clients hold WebSockets to stateless gateways. Services publish events to Kafka; the Notification Service routes them through Redis Pub/Sub to whichever gateway holds the user, or falls back to mobile push. Missed events are fetched over REST.",
      nodes: [
        { id: "client", kind: "mobile", label: "Mobile / Web App", x: 0, y: 140 },
        { id: "lb", kind: "lb", label: "L4 Load Balancer", x: 260, y: 125 },
        { id: "ws1", kind: "websocket", label: "WS Gateway 1", x: 520, y: 0 },
        { id: "ws2", kind: "websocket", label: "WS Gateway 2", x: 520, y: 280 },
        { id: "presence", kind: "cache", label: "Presence (Redis TTL)", x: 800, y: -140 },
        { id: "pubsub", kind: "cache", label: "Redis Pub/Sub", x: 800, y: 140 },
        { id: "notif", kind: "service", label: "Notification Service", x: 1080, y: 140 },
        { id: "kafka", kind: "queue", label: "Event Stream (Kafka)", x: 1340, y: 140 },
        { id: "domain", kind: "service", label: "Chat / Order Service", x: 1340, y: 0 },
        { id: "push", kind: "external", label: "APNs / FCM", x: 1080, y: 300 },
        { id: "history", kind: "service", label: "History API", x: 520, y: 420 },
        { id: "events", kind: "nosql", label: "Event Store", x: 800, y: 410 },
      ],
      edges: [
        ["client", "lb", "wss://"],
        ["lb", "ws1"],
        ["lb", "ws2"],
        ["ws1", "pubsub", "subscribe"],
        ["ws2", "pubsub", "subscribe"],
        ["ws1", "presence", "heartbeat"],
        ["domain", "kafka", "events"],
        ["kafka", "notif"],
        ["notif", "presence", "online?"],
        ["notif", "pubsub", "PUBLISH user:42"],
        ["notif", "push", "if offline"],
        ["client", "history", "catch-up (REST)"],
        ["history", "events"],
      ],
    },
    walkthrough: [
      { title: "Connect", detail: "The app opens `wss://` through the L4 load balancer, which picks a gateway. The gateway authenticates the token from the handshake and subscribes to the Redis channel `user:42`." },
      { title: "Heartbeat and presence", detail: "Every 30s the client pings; the gateway refreshes `presence:42` with a 60s TTL. If pings stop, the key expires and the user appears offline." },
      { title: "An event happens", detail: "The Chat or Order Service writes the event durably (with a sequence number) and publishes it to Kafka." },
      { title: "Decide recipients", detail: "The Notification Service consumes the event, works out who should receive it, and checks presence for each recipient." },
      { title: "Route to the right gateway", detail: "For online users it runs `PUBLISH user:42 payload`. Only the gateway subscribed to that channel receives it and writes a frame to the socket, usually within 100ms end to end." },
      { title: "Offline fallback", detail: "For offline users it sends a short alert through APNs/FCM instead." },
      { title: "Catch-up after reconnect", detail: "On reconnect the client calls the History API with its last sequence number, fetches missed events from the Event Store, then continues on the live socket." },
    ],
    cases: [
      { scenario: "A gateway server crashes with 80,000 connections", handling: "Clients detect the closed socket, reconnect with jittered backoff to other gateways, and call the History API to fetch anything sent during the gap. Its Redis subscriptions disappear with the connection, so nothing is routed to the dead node." },
      { scenario: "User is connected on phone and laptop at once", handling: "Both gateways subscribe to `user:42`, so a single PUBLISH reaches both devices. Presence stores a set of devices rather than a single value." },
      { scenario: "Message published while the user is reconnecting", handling: "Pub/Sub drops it (no subscriber yet), but it is in the Event Store with a sequence number; the catch-up call returns it." },
      { scenario: "Duplicate or out-of-order delivery", handling: "Clients dedupe and sort by sequence number. The server never relies on arrival order over different paths (live vs catch-up)." },
      { scenario: "Thundering herd after a deploy or outage", handling: "Gateways drain gradually; clients use exponential backoff with random jitter; the load balancer limits new connections per second." },
      { scenario: "A very hot channel (live match with 2M viewers)", handling: "Per-user channels would mean 2M publishes. Use a topic channel (`match:991`) that each gateway subscribes to once, then fan out locally to its own connections." },
      { scenario: "Corporate proxy blocks WebSockets", handling: "Fall back to SSE or long polling behind the same API (libraries like Socket.IO do this automatically)." },
      { scenario: "Slow client cannot keep up", handling: "Gateways keep a bounded send buffer per connection. When it fills, drop low-priority updates (typing indicators) or disconnect the client and let it catch up via REST." },
    ],
    tradeoffs: [
      { option: "Short polling", pros: "Trivial to build, cache and scale; stateless servers", cons: "Wasted requests and latency equal to the polling interval" },
      { option: "SSE", pros: "Plain HTTP, auto-reconnect, works through most proxies", cons: "Server → client only; browsers limit connections per domain on HTTP/1.1" },
      { option: "WebSocket", pros: "Full duplex, lowest overhead per message", cons: "Stateful servers, custom load balancing, heartbeat and reconnect logic" },
      { option: "Redis Pub/Sub routing", pros: "Publishers need no knowledge of gateways; very simple", cons: "No persistence; every message crosses Redis, which must itself scale" },
      { option: "Connection registry + direct RPC", pros: "One less hop; can target a specific device", cons: "Stale registry entries when gateways die; more code to maintain" },
    ],
    interviewQuestions: [
      { question: "Why not store presence in PostgreSQL?", answer: "Presence changes on every heartbeat for every online user: millions of writes per minute of data nobody needs to keep. A Redis key with a TTL expires automatically and costs almost nothing." },
      { question: "How do you deliver a message to a user connected to a different server?", answer: "Gateways subscribe to a Pub/Sub channel per connected user (or register user → gateway in a registry). The publisher sends to the channel and only the gateway holding the connection forwards it." },
      { question: "How do you guarantee the user doesn't miss messages?", answer: "Real-time push is best-effort. Every message is stored durably with a per-conversation sequence number, and clients fetch everything after their last seen sequence on reconnect." },
      { question: "How many servers do you need for 10M concurrent users?", answer: "At ~50k connections per gateway, about 200 gateways, plus headroom (say 30%) for failures and deploys. Bandwidth is rarely the bottleneck; memory and file descriptors are." },
      { question: "When would you choose SSE over WebSockets?", answer: "When data flows only server → client (notifications, live dashboards, LLM token streaming). SSE runs over normal HTTP, so auth, proxies and HTTP/2 multiplexing work unchanged." },
    ],
    keyTakeaways: [
      "Separate the transport (polling, SSE, WebSocket) from server-side routing; the routing is the hard part.",
      "Gateways are stateful only in their connections; keep all durable state elsewhere.",
      "Real-time delivery is best-effort: persist events with sequence numbers and let clients catch up.",
      "Presence belongs in a TTL key, not a database row.",
      "Plan for reconnect storms: heartbeats, jittered backoff and graceful draining.",
    ],
    challenges: [
      {
        id: "typing-indicators",
        title: "Typing indicators and read receipts",
        level: "Beginner",
        description: "Show \"Alice is typing…\" and blue ticks when a message is read. These are extremely frequent, ephemeral events that should not overload the durable path.",
        requirements: [
          "Typing events travel client → gateway → Pub/Sub without touching Kafka or the Event Store",
          "Throttle typing events (at most one every 3 seconds per user per chat)",
          "Read receipts are durable: store the last read sequence per user per conversation",
        ],
        hints: ["Ephemeral events can be dropped safely; receipts cannot.", "Store read position as one row per (user, conversation), not one row per message."],
      },
      {
        id: "live-broadcast",
        title: "Live broadcast to 2M viewers",
        level: "Advanced",
        description: "Push live score updates for a football final to 2 million connected viewers within 1 second.",
        requirements: [
          "Use topic channels instead of per-user channels",
          "Show how a single update fans out to ~40 gateways and then to local connections",
          "Explain how to handle viewers joining late (snapshot + live updates)",
          "Add a CDN-backed polling fallback for clients that cannot hold a socket",
        ],
        hints: ["Each gateway subscribes to `match:991` once, no matter how many local viewers it has.", "A cached `GET /matches/991/snapshot` on the CDN absorbs late joiners."],
      },
      {
        id: "multi-region-realtime",
        title: "Multi-region real-time delivery",
        level: "Advanced",
        description: "Users in Asia and Europe chat with each other. Each connects to the nearest region; messages must cross regions quickly.",
        requirements: [
          "Gateways and Pub/Sub in each region",
          "A cross-region bridge for events whose recipient is in another region",
          "A global or replicated presence lookup",
          "Explain the latency budget (intra-region vs cross-region)",
        ],
        hints: ["Kafka MirrorMaker or a managed global stream can bridge regions.", "Store a user's home region in presence so publishers know where to route."],
      },
      {
        id: "delivery-guarantees",
        title: "End-to-end delivery acknowledgements",
        level: "Intermediate",
        description: "Product wants a guarantee that critical alerts (security warnings) reach the device, with retries until the client confirms.",
        requirements: [
          "Client sends an ACK frame with the event sequence number",
          "Unacked critical events are retried on reconnect and escalated to push after a timeout",
          "Show where pending acknowledgements are stored",
        ],
        hints: ["A sorted set per user keyed by deadline works well for pending acks.", "Idempotent client handling makes retries safe."],
      },
    ],
  },
  {
    id: "large-file-upload",
    category: "patterns",
    title: "Handling Large Files",
    summary:
      "Move gigabytes without melting your servers: clients upload directly to object storage with presigned multipart URLs, processing happens asynchronously, and downloads are served from a CDN.",
    level: "Intermediate",
    minutes: 20,
    lesson: [
      {
        heading: "1. Why not just POST the file to your API?",
        paragraphs: [
          "Streaming a 4 GB video through an application server ties up a connection, memory and bandwidth for minutes, and a single network hiccup means restarting from zero. Application servers are sized for thousands of small requests, not hundreds of long transfers. Load balancers and gateways often cap request bodies too (API Gateway at 10 MB, many proxies at 100 MB).",
          "The pattern: **your servers handle metadata and permissions; object storage handles bytes.**",
        ],
      },
      {
        heading: "2. Presigned URLs",
        paragraphs: [
          "A presigned URL is a normal S3 (or GCS / Azure Blob) URL with a signature and expiry in the query string. Your service generates it with its own credentials, scoped to one object key and one HTTP method, valid for e.g. 15 minutes. The client can then `PUT` directly to storage without ever holding cloud credentials.",
        ],
        code: {
          language: "http",
          content: `POST /uploads   { "fileName": "lecture.mp4", "size": 4294967296, "contentType": "video/mp4" }
201 → { "uploadId": "up_81f", "partSize": 16777216,
        "parts": [ { "partNumber": 1, "url": "https://bucket.s3...&X-Amz-Signature=..." }, ... ] }

PUT <part url>   (16 MB of bytes)   → 200, ETag: "a1b2..."

POST /uploads/up_81f/complete   { "parts": [ { "partNumber": 1, "etag": "a1b2..." }, ... ] }`,
        },
        callout: {
          kind: "warning",
          text: "Validate before signing: check the user's quota, allowed content types and maximum size, and choose the object key yourself (e.g. `uploads/{userId}/{uuid}`). Never let clients pick arbitrary keys.",
        },
      },
      {
        heading: "3. Multipart and resumable uploads",
        paragraphs: [
          "S3 multipart upload splits a file into parts of 5 MB–5 GB (up to 10,000 parts, 5 TB total). Parts upload **in parallel** and **independently**: if part 137 fails, only that 16 MB is retried. The client records which parts succeeded (locally and via the server's session), so after closing the laptop it can resume where it left off.",
        ],
        table: {
          headers: ["File size", "Suggested part size", "Parts", "Parallelism"],
          rows: [
            ["< 100 MB", "Single PUT", "1", "1"],
            ["100 MB – 10 GB", "16 MB", "7 – 640", "4–8 concurrent parts"],
            ["10 GB – 1 TB", "128 MB", "80 – 8,000", "8–16 concurrent parts"],
          ],
        },
      },
      {
        heading: "4. Tracking state in a metadata database",
        paragraphs: [
          "Object storage knows bytes; your database knows meaning. Each file has a row with owner, key, size, checksum and a **status state machine**:",
        ],
        bullets: [
          "`PENDING_UPLOAD`: session created, URLs issued.",
          "`UPLOADED`: complete call succeeded (or the storage event arrived).",
          "`PROCESSING`: scanning, transcoding, thumbnailing.",
          "`READY`: visible to users. `FAILED`: processing error, with reason.",
          "Stale `PENDING_UPLOAD` sessions are expired by a cron job, and a bucket lifecycle rule aborts incomplete multipart uploads after 24 hours so you do not pay for orphaned parts.",
        ],
      },
      {
        heading: "5. Asynchronous processing",
        paragraphs: [
          "When the object lands, storage emits an event (`ObjectCreated`) to a queue. Workers pick it up and run the pipeline: virus scan, content-type sniffing (never trust the extension), thumbnails, video transcoding into multiple bitrates, text extraction for search. Results go to a separate processed bucket and the metadata row flips to `READY`.",
          "Processing is slow (a 1-hour video can take 10+ minutes to transcode), so the client is told \"processing\" immediately and notified later.",
        ],
      },
      {
        heading: "6. Downloads through a CDN",
        paragraphs: [
          "Downloads are served from a CDN in front of the processed bucket, never from app servers. For private files, the API returns a **signed CDN URL** (or sets a signed cookie) valid for a few minutes. The CDN supports HTTP range requests, so video players can seek and downloads can resume.",
        ],
        callout: {
          kind: "tip",
          text: "Keep the bucket private and allow access only through the CDN (Origin Access Control on CloudFront). Then a leaked bucket URL is useless, and you control expiry and revocation in one place.",
        },
      },
      {
        heading: "7. Integrity and deduplication",
        paragraphs: [
          "Ask the client to send a checksum (SHA-256 or per-part MD5). Storage verifies part checksums on upload; you store the whole-file hash. The same hash also enables **content-addressed deduplication**: if 10,000 users upload the same popular PDF, store the bytes once and point 10,000 metadata rows at it.",
        ],
      },
    ],
    architecture: {
      caption:
        "The File API only handles metadata and signing. Bytes flow straight from the client to the raw bucket, storage events trigger asynchronous processing, and downloads come from the CDN.",
      nodes: [
        { id: "client", kind: "client", label: "Uploader App", x: 0, y: 140 },
        { id: "gw", kind: "gateway", x: 260, y: 0 },
        { id: "api", kind: "service", label: "File API", x: 520, y: 0 },
        { id: "meta", kind: "sql", label: "Metadata DB", x: 800, y: -5 },
        { id: "raw", kind: "storage", label: "Raw Bucket (S3)", x: 520, y: 200 },
        { id: "queue", kind: "queue", label: "Upload Events", x: 800, y: 200 },
        { id: "worker", kind: "worker", label: "Scan + Transcode", x: 1080, y: 200 },
        { id: "processed", kind: "storage", label: "Processed Bucket", x: 1080, y: 380 },
        { id: "cdn", kind: "cdn", x: 820, y: 380 },
        { id: "cron", kind: "scheduler", label: "Session Cleanup", x: 1080, y: 0 },
      ],
      edges: [
        ["client", "gw", "1. init upload"],
        ["gw", "api"],
        ["api", "meta", "session + status"],
        ["api", "raw", "init multipart"],
        ["client", "raw", "2. PUT parts"],
        ["raw", "queue", "ObjectCreated"],
        ["queue", "worker"],
        ["worker", "processed", "outputs"],
        ["worker", "meta", "status=READY"],
        ["cdn", "processed", "origin"],
        ["client", "cdn", "3. GET signed URL"],
        ["cron", "meta", "expire sessions"],
      ],
    },
    walkthrough: [
      { title: "Start a session", detail: "The client sends file name, size and type to `POST /uploads`. The File API checks quota and type, creates a `PENDING_UPLOAD` row, calls CreateMultipartUpload, and returns presigned URLs for every part." },
      { title: "Upload parts directly", detail: "The client PUTs 16 MB parts straight to the raw bucket, 4–8 at a time, retrying any part that fails. App servers carry zero file bytes." },
      { title: "Complete", detail: "The client calls `/complete` with the part ETags. The File API calls CompleteMultipartUpload and marks the row `UPLOADED`." },
      { title: "Trigger processing", detail: "The bucket emits `ObjectCreated` into the Upload Events queue. A worker sets status `PROCESSING`, scans for malware, sniffs the real content type, and transcodes or creates thumbnails." },
      { title: "Publish results", detail: "Outputs are written to the processed bucket, and the metadata row becomes `READY` (or `FAILED` with a reason)." },
      { title: "Download", detail: "When someone opens the file, the File API checks permission and returns a short-lived signed CDN URL. The CDN serves it from the edge, fetching from the processed bucket only on a miss." },
      { title: "Clean up", detail: "A cron job expires sessions stuck in `PENDING_UPLOAD` for more than 24 hours, and a lifecycle rule aborts their incomplete multipart uploads." },
    ],
    cases: [
      { scenario: "Network drops at 70% of a 5 GB upload", handling: "Completed parts are already stored. The client asks the API which parts exist (ListParts) and uploads only the remainder." },
      { scenario: "Presigned URL expires mid-upload", handling: "The client requests fresh URLs for the remaining parts using the same uploadId; the session, not the URL, is the unit of progress." },
      { scenario: "User uploads malware renamed to .jpg", handling: "Workers sniff magic bytes and run antivirus before `READY`. Infected files are quarantined and never served." },
      { scenario: "Client never calls /complete", handling: "The session stays `PENDING_UPLOAD`; the cleanup cron marks it expired and the lifecycle rule deletes orphaned parts after 24 hours." },
      { scenario: "Transcoding worker crashes halfway", handling: "The queue message was not acknowledged, so it becomes visible again and another worker retries. Outputs are written under deterministic keys, so retries overwrite rather than duplicate." },
      { scenario: "The same event is delivered twice", handling: "Workers are idempotent: they check the current status and skip if the file is already `READY` for that version." },
      { scenario: "A file goes viral (1M downloads in an hour)", handling: "The CDN serves it from edge caches; the origin bucket sees only a handful of requests per region." },
      { scenario: "User deletes a file that is cached on the CDN", handling: "Mark it deleted in metadata, stop issuing signed URLs (existing ones expire in minutes), and send a CDN purge for the path." },
    ],
    tradeoffs: [
      { option: "Upload through app servers", pros: "Simple; easy to inspect and validate bytes inline", cons: "Servers become bandwidth bottlenecks; no resumability; body size limits" },
      { option: "Presigned direct upload", pros: "Infinite scale from storage; servers stay small; resumable with multipart", cons: "Validation happens after upload; more client logic" },
      { option: "Large parts (128 MB)", pros: "Fewer requests and less overhead", cons: "More data lost per failed part; slower progress feedback" },
      { option: "Synchronous processing", pros: "File is usable the moment upload finishes", cons: "Request timeouts; one slow transcode blocks the user" },
    ],
    interviewQuestions: [
      { question: "How does the client upload without AWS credentials?", answer: "The server signs a URL scoped to one key, one method and a short expiry with its own credentials. The client just performs an HTTP PUT to that URL." },
      { question: "How do you make uploads resumable?", answer: "Use multipart upload with a server-side session. Each part is independent, so after a failure the client lists uploaded parts and continues with the missing ones." },
      { question: "How do you know when processing is done?", answer: "The metadata row has a status. Clients poll `GET /files/{id}` or get a WebSocket/push notification when the worker flips it to READY." },
      { question: "How do you protect private files on a CDN?", answer: "Keep the bucket private behind origin access control and hand out signed CDN URLs or cookies that expire after a few minutes." },
      { question: "How would you deduplicate identical uploads?", answer: "Compute a content hash. If a blob with that hash already exists, skip the upload and create a new metadata row pointing at the existing object (with reference counting for deletes)." },
    ],
    keyTakeaways: [
      "App servers move metadata; object storage moves bytes.",
      "Presigned multipart uploads give parallelism, resumability and no body-size limits.",
      "Track every file with an explicit status state machine in your database.",
      "Process asynchronously from storage events, with idempotent workers.",
      "Serve downloads from a CDN with signed, short-lived URLs.",
    ],
    challenges: [
      {
        id: "folder-sync",
        title: "Desktop folder sync (Dropbox-style)",
        level: "Advanced",
        description: "Keep a local folder in sync across devices. When a user edits a 2 GB file, only the changed chunks should be uploaded.",
        requirements: [
          "Split files into content-defined chunks and store them by hash",
          "A file version is a list of chunk hashes in the metadata DB",
          "Other devices learn about new versions via a notification channel",
          "Explain conflict handling when two devices edit offline",
        ],
        hints: ["Rolling-hash chunking (like rsync) keeps chunk boundaries stable when bytes are inserted.", "On conflict, keep both copies and let the user decide."],
      },
      {
        id: "image-variants",
        title: "On-demand image resizing",
        level: "Intermediate",
        description: "The mobile app needs avatars in 10 sizes and formats (WebP, AVIF). Pre-generating every variant is wasteful.",
        requirements: [
          "Resize service behind the CDN that generates a variant on first request",
          "Cache generated variants at the CDN and in a variants bucket",
          "Restrict allowed sizes to prevent abuse",
        ],
        hints: ["URLs like `/img/{id}?w=200&fmt=webp` become cache keys.", "An allow-list of widths stops attackers generating millions of variants."],
      },
      {
        id: "upload-quotas",
        title: "Per-user storage quotas and billing",
        level: "Beginner",
        description: "Free users get 15 GB; paid users 2 TB. Uploads must be rejected before they start when the quota would be exceeded.",
        requirements: [
          "Check and reserve quota when the upload session is created",
          "Release the reservation if the session expires or fails",
          "Store per-user usage counters and reconcile them nightly",
        ],
        hints: ["Reserve the declared size up front, then correct to the real size on completion.", "A nightly job can recompute usage from metadata to fix drift."],
      },
      {
        id: "video-streaming-upgrade",
        title: "Adaptive video streaming",
        level: "Intermediate",
        description: "Turn uploaded videos into HLS streams with 240p–1080p renditions so playback adapts to the viewer's bandwidth.",
        requirements: [
          "Split the video into segments and transcode them in parallel",
          "Generate a master playlist referencing each rendition",
          "Serve segments and playlists through the CDN",
        ],
        hints: ["Segmenting first lets 100 workers transcode one video at once.", "Playlists are tiny; cache them with a short TTL while segments get a long one."],
      },
    ],
  },
  {
    id: "fan-out",
    category: "patterns",
    title: "Fan-out on Write vs Read",
    summary:
      "When one action must reach many readers (a post to followers, a message to a group), decide whether to do the work at write time (push) or read time (pull), and use a hybrid for celebrities.",
    level: "Advanced",
    minutes: 22,
    lesson: [
      {
        heading: "1. The problem",
        paragraphs: [
          "A user opens their home feed and expects to see the latest posts from the 300 people they follow, sorted by time, in under 200ms. There are two fundamentally different ways to build that list, and the right answer depends on the follower distribution.",
        ],
      },
      {
        heading: "2. Fan-out on write (push)",
        paragraphs: [
          "When Alice posts, a worker looks up her followers and **inserts the post ID into each follower's precomputed feed** (typically a Redis list or sorted set capped at ~800 entries). Reading a feed becomes a single key lookup.",
        ],
        bullets: [
          "Reads are O(1) and blazing fast, which matters because reads outnumber writes ~100:1.",
          "Writes are amplified: one post by a user with 1,000 followers means 1,000 cache writes.",
          "Work is wasted on inactive followers who never open the app.",
        ],
      },
      {
        heading: "3. Fan-out on read (pull)",
        paragraphs: [
          "Store each post once, in the author's timeline. When Bob opens his feed, fetch the recent posts of everyone he follows and **merge them at read time** (a k-way merge by timestamp).",
        ],
        bullets: [
          "Writes are cheap: one insert per post.",
          "Reads are expensive: following 300 accounts means 300 timeline reads plus a merge on every refresh.",
          "Always fresh, and no wasted work for inactive users.",
        ],
      },
      {
        heading: "4. The celebrity problem",
        paragraphs: [
          "Follower counts follow a power law. A celebrity with **50 million followers** posting under pure push creates 50M cache writes. Even at 1M writes/sec that takes almost a minute, during which the queue backs up for everyone else, and the celebrity might post again.",
        ],
        table: {
          headers: ["Author type", "Followers", "Push cost per post", "Strategy"],
          rows: [
            ["Typical user", "~200", "200 writes", "Push"],
            ["Popular creator", "~50,000", "50k writes", "Push (async, lower priority)"],
            ["Celebrity", "> 1,000,000", "1M+ writes", "Pull: merge at read time"],
          ],
        },
      },
      {
        heading: "5. The hybrid answer",
        paragraphs: [
          "Production systems (Twitter/X famously) combine both: **push for normal authors, pull for celebrities**. Bob's feed = his precomputed feed list + the recent posts of the handful of celebrities he follows, merged at read time. Because a user follows only a few celebrities, the read-time merge stays small.",
        ],
        callout: {
          kind: "tip",
          text: "Say the threshold out loud (e.g. 1M followers, or dynamically based on fan-out cost) and mention you'd also skip pushing to inactive users (not seen in 30 days); their feeds are rebuilt by pull when they return.",
        },
      },
      {
        heading: "6. What to store in the feed",
        paragraphs: [
          "Feeds hold **post IDs only** (8 bytes each), not post bodies. 800 IDs × 200M users ≈ 1.3 TB, which fits in a Redis cluster. Post content lives in a post store with its own cache; the feed service **hydrates** IDs into full posts in one batched multi-get. Edits and deletes then only touch one place.",
        ],
        code: {
          language: "text",
          content: `feed:{userId}            → Redis list of post IDs, newest first (LTRIM to 800)
celeb_timeline:{authorId} → Redis sorted set of the celebrity's recent post IDs
post:{postId}             → cached post body, author, counts`,
        },
      },
      {
        heading: "7. Ordering and pagination",
        paragraphs: [
          "Use time-sortable IDs (Snowflake-style: timestamp + machine + sequence) so sorting by ID equals sorting by time. Paginate with a cursor (`?before=postId`), never with offsets, because new posts arriving at the top would shift every page.",
        ],
      },
    ],
    architecture: {
      caption:
        "Normal posts are pushed into followers' feed caches by fan-out workers. Celebrity posts go only to the celebrity's timeline and are merged in at read time. Feeds hold IDs that the Feed Service hydrates from the post cache.",
      nodes: [
        { id: "client", kind: "mobile", label: "Mobile App", x: 0, y: 140 },
        { id: "gw", kind: "gateway", x: 260, y: 140 },
        { id: "post", kind: "service", label: "Post Service", x: 520, y: 0 },
        { id: "postdb", kind: "nosql", label: "Post DB", x: 800, y: -5 },
        { id: "queue", kind: "queue", label: "New Post Events", x: 800, y: 130 },
        { id: "fanout", kind: "worker", label: "Fan-out Workers", x: 1080, y: 130 },
        { id: "graph", kind: "sql", label: "Follow Graph", x: 1360, y: 125 },
        { id: "feeds", kind: "cache", label: "Feed Cache (Redis)", x: 1080, y: 300 },
        { id: "feedsvc", kind: "service", label: "Feed Service", x: 520, y: 280 },
        { id: "postcache", kind: "cache", label: "Post Cache", x: 800, y: 420 },
        { id: "celeb", kind: "cache", label: "Celebrity Timelines", x: 260, y: 420 },
      ],
      edges: [
        ["client", "gw"],
        ["gw", "post", "POST /posts"],
        ["gw", "feedsvc", "GET /feed"],
        ["post", "postdb", "store"],
        ["post", "queue", "PostCreated"],
        ["post", "celeb", "if celebrity"],
        ["queue", "fanout"],
        ["fanout", "graph", "followers"],
        ["fanout", "feeds", "LPUSH post_id"],
        ["feedsvc", "feeds", "1. read IDs"],
        ["feedsvc", "celeb", "2. merge celebs"],
        ["feedsvc", "postcache", "3. hydrate"],
      ],
    },
    walkthrough: [
      { title: "Publish", detail: "Alice calls `POST /posts`. The Post Service stores the post in the Post DB with a time-sortable ID." },
      { title: "Route by author type", detail: "If Alice has fewer than 1M followers, the service emits a PostCreated event. If she is a celebrity, it only adds the ID to her celebrity timeline and skips fan-out." },
      { title: "Fan out", detail: "Fan-out workers page through Alice's followers from the Follow Graph (1,000 at a time), skip inactive users, and LPUSH the post ID into each follower's feed list, trimming it to 800 entries." },
      { title: "Read the feed", detail: "Bob opens the app. The Feed Service reads the first 50 IDs from `feed:bob`." },
      { title: "Merge celebrities", detail: "It fetches the recent IDs from the timelines of the celebrities Bob follows and merges them by ID (that is, by time)." },
      { title: "Hydrate", detail: "It batch-fetches post bodies for the merged IDs from the Post Cache (falling back to the Post DB), drops deleted posts, and returns the page with a `before` cursor." },
    ],
    cases: [
      { scenario: "A celebrity with 50M followers posts", handling: "No fan-out happens. The post appears in followers' feeds through the read-time merge, so the write is a single insert." },
      { scenario: "User follows someone new", handling: "Backfill their recent posts into the follower's feed asynchronously, or simply rely on pull for that author until new posts arrive." },
      { scenario: "User unfollows someone", handling: "Filter that author's posts out during hydration immediately; lazily remove the IDs from the feed list in the background." },
      { scenario: "A post is deleted or edited", handling: "Feeds store only IDs, so update the post store and cache once. Hydration skips deleted posts." },
      { scenario: "Inactive user returns after 6 months", handling: "Their feed was not maintained. Rebuild it on demand with fan-out on read, then resume push." },
      { scenario: "Fan-out queue backs up during a traffic spike", handling: "Feeds become a little stale, but reads still work. Scale workers horizontally; prioritise active users' feeds first." },
      { scenario: "Feed cache node is lost", handling: "Feeds are derived data. Rebuild affected users' feeds from the Follow Graph and Post DB on first read." },
    ],
    tradeoffs: [
      { option: "Fan-out on write", pros: "Fastest reads; simple read path", cons: "Write amplification; wasted work for inactive users; celebrity spikes" },
      { option: "Fan-out on read", pros: "Cheap writes; always fresh; no wasted work", cons: "Slow, expensive reads that grow with the number of followees" },
      { option: "Hybrid", pros: "Fast reads with bounded write cost", cons: "Two code paths and a merge step to maintain" },
      { option: "IDs vs full posts in feeds", pros: "IDs: small and edit-friendly", cons: "IDs require a hydration step and a post cache" },
    ],
    interviewQuestions: [
      { question: "Why not always fan out on read?", answer: "Reads dominate. Merging 300 timelines on every refresh for 200M daily users costs far more than doing the work once per post." },
      { question: "How do you choose the celebrity threshold?", answer: "By cost: when pushing a post would take longer than the freshness budget or exceed a write budget (for example 1M followers). It can be dynamic per author." },
      { question: "How big is the feed cache?", answer: "800 IDs × 8 bytes × 200M users ≈ 1.3 TB plus overhead, spread over a Redis cluster. Storing IDs rather than bodies keeps it manageable." },
      { question: "How do you rank the feed instead of sorting by time?", answer: "Candidate generation stays the same (push + pull). A ranking service then scores candidates with features like affinity, recency and engagement before returning the page." },
      { question: "What happens if fan-out lags?", answer: "Feeds are eventually consistent. Users may see a post a few seconds late, which is acceptable for social feeds, and the author sees their own post immediately via read-your-writes." },
    ],
    keyTakeaways: [
      "Push makes reads cheap and writes expensive; pull does the opposite.",
      "Follower counts are power-law distributed, so use a hybrid: push for most, pull for celebrities.",
      "Feeds store IDs; content is hydrated from a post cache.",
      "Skip fan-out for inactive users and rebuild their feeds on demand.",
      "Use time-sortable IDs and cursor pagination.",
    ],
    challenges: [
      {
        id: "ranked-feed",
        title: "Ranked feed instead of chronological",
        level: "Advanced",
        description: "Replace the time-ordered feed with a relevance-ranked one, without increasing p99 latency beyond 300ms.",
        requirements: [
          "Candidate generation from the existing feed cache and celebrity timelines",
          "A ranking service with a feature store (affinity, engagement, recency)",
          "Cache ranked results briefly per user",
        ],
        hints: ["Rank only ~500 candidates, not the whole history.", "Precompute heavy features offline; fetch them in one batch."],
      },
      {
        id: "group-feeds",
        title: "Groups with 1M members",
        level: "Intermediate",
        description: "Add community groups. Posts in a group should appear in members' feeds, but some groups are huge.",
        requirements: [
          "Treat a group like an author with a configurable push/pull strategy",
          "Store group membership and use it in fan-out",
          "Handle a member leaving a group",
        ],
        hints: ["Large groups behave like celebrities: store their posts on a group timeline and merge at read time."],
      },
      {
        id: "new-post-banner",
        title: "\"New posts\" live banner",
        level: "Beginner",
        description: "While a user is viewing their feed, show a \"12 new posts\" banner without them refreshing.",
        requirements: [
          "Notify online followers when their feed receives new items",
          "Batch notifications so a busy feed does not send one event per post",
          "Fetch the new posts only when the user taps the banner",
        ],
        hints: ["Fan-out workers can publish a lightweight counter event to a real-time gateway.", "Debounce to one update every 10 seconds per user."],
      },
    ],
  },
  {
    id: "contention",
    category: "patterns",
    title: "Handling Contention",
    summary:
      "Thousands of users want the same seat, the same last item, the same username. Learn when to use pessimistic locks, optimistic concurrency, atomic operations, distributed locks with fencing tokens, queues and timed reservations.",
    level: "Advanced",
    minutes: 24,
    lesson: [
      {
        heading: "1. What contention looks like",
        paragraphs: [
          "Two requests read the same row, both see \"1 seat left\", both write \"0 seats left\", and you have sold the seat twice. This is a **race condition (lost update)**. It becomes severe under contention: a concert on-sale where 100,000 users target 20,000 seats in the first minute, or a flash sale for 500 phones.",
          "Every technique below has one goal: make **check-and-update a single atomic step**, or serialise access so only one actor changes the resource at a time.",
        ],
      },
      {
        heading: "2. Pessimistic locking",
        paragraphs: [
          "Lock the row before reading it, so no one else can change it until you commit.",
        ],
        code: {
          language: "sql",
          content: `BEGIN;
SELECT status FROM seats WHERE id = 'A12' FOR UPDATE;   -- others block here
UPDATE seats SET status = 'HELD', held_by = 42 WHERE id = 'A12';
COMMIT;`,
        },
        bullets: [
          "Correct and easy to reason about within one database.",
          "Throughput collapses on hot rows: every request queues behind the lock holder.",
          "Never hold a DB lock across slow work (like calling a payment provider).",
        ],
      },
      {
        heading: "3. Optimistic concurrency control",
        paragraphs: [
          "Don't lock; instead detect conflicts at write time with a version column or a conditional update. If someone else changed the row first, your update affects 0 rows and you retry or fail.",
        ],
        code: {
          language: "sql",
          content: `-- version check
UPDATE seats SET status = 'HELD', held_by = 42, version = version + 1
WHERE id = 'A12' AND version = 7;          -- 0 rows → someone beat you

-- or a condition on the state itself (atomic decrement)
UPDATE inventory SET qty = qty - 1 WHERE sku = 'PHONE' AND qty > 0;`,
        },
        callout: {
          kind: "tip",
          text: "The conditional decrement `WHERE qty > 0` is the single most useful line in contention interviews: it is atomic, needs no explicit lock, and makes overselling impossible.",
        },
      },
      {
        heading: "4. Atomic operations in Redis",
        paragraphs: [
          "When a single database row receives tens of thousands of writes per second, move the hot counter to Redis, where commands run single-threaded and are atomic: `DECR stock:phone` returns the new value; if it is negative, `INCR` it back and reject. For multi-step logic (check user limit, decrement stock, record buyer), use a **Lua script**, which executes atomically.",
          "Redis becomes the gatekeeper and the database stays the source of truth: winners are written to the DB asynchronously through a queue.",
        ],
      },
      {
        heading: "5. Distributed locks and fencing tokens",
        paragraphs: [
          "Sometimes you need mutual exclusion across services for a longer operation (e.g. only one worker may rebuild a seat map). A Redis lock is `SET lock:seatmap:991 <owner> NX PX 30000`, but a process can pause (GC, network) beyond the lock's expiry while still believing it holds the lock.",
          "The fix is a **fencing token**: the lock service hands out a monotonically increasing number with each acquisition, and the protected resource rejects writes carrying a token lower than the last one it accepted. ZooKeeper/etcd provide this naturally; with Redis you must add it.",
        ],
        callout: {
          kind: "warning",
          text: "A lock without fencing only gives efficiency (avoid duplicate work), not correctness. If double execution would corrupt data, either use fencing tokens or make the final write conditional in the database.",
        },
      },
      {
        heading: "6. Reservations with a TTL",
        paragraphs: [
          "Checkout takes minutes (entering card details, 3-D Secure). Don't lock while the user types. Instead, **reserve** the item for a fixed window: set the seat to `HELD` with `held_until = now() + 10 minutes`. Payment success converts the hold to `SOLD`; expiry (via Redis TTL or a sweeper job) returns the seat to `AVAILABLE`.",
        ],
        table: {
          headers: ["Seat state", "Entered when", "Leaves when"],
          rows: [
            ["AVAILABLE", "Initial, or hold expired / payment failed", "A user reserves it"],
            ["HELD", "Conditional update succeeded", "Payment succeeds (SOLD) or 10 min pass (AVAILABLE)"],
            ["SOLD", "Payment confirmed", "Refund flow only"],
          ],
        },
      },
      {
        heading: "7. Queues and admission control",
        paragraphs: [
          "At extreme scale, the best way to handle contention is to **not let it reach the database**. A virtual waiting room admits users at the rate the booking system can serve (say 2,000/minute), giving each a signed admission token. A queue can also serialise all writes for one resource onto one consumer (partition by event ID), eliminating races by design.",
        ],
      },
    ],
    architecture: {
      caption:
        "A waiting room meters traffic. The Booking Service holds seats atomically in Redis, confirms them with a conditional update in the database, charges payment, and a sweeper releases expired holds.",
      nodes: [
        { id: "client", kind: "client", label: "Fan's Browser", x: 0, y: 140 },
        { id: "wait", kind: "gateway", label: "Waiting Room", x: 260, y: 140 },
        { id: "tokens", kind: "cache", label: "Admission Tokens", x: 260, y: -20 },
        { id: "booking", kind: "service", label: "Booking Service", x: 520, y: 140 },
        { id: "holds", kind: "cache", label: "Seat Holds (Redis)", x: 800, y: -20 },
        { id: "db", kind: "sql", label: "Inventory DB", x: 805, y: 135 },
        { id: "pay", kind: "external", label: "Payment Provider", x: 1080, y: 320 },
        { id: "queue", kind: "queue", label: "Booking Events", x: 520, y: 320 },
        { id: "worker", kind: "worker", label: "Ticket Issuer", x: 800, y: 320 },
        { id: "sweeper", kind: "scheduler", label: "Hold Sweeper", x: 1080, y: -20 },
      ],
      edges: [
        ["client", "wait", "join queue"],
        ["wait", "tokens", "issue token"],
        ["wait", "booking", "admitted only"],
        ["booking", "holds", "SET NX EX 600"],
        ["booking", "db", "conditional UPDATE"],
        ["booking", "pay", "charge"],
        ["booking", "queue", "BookingConfirmed"],
        ["queue", "worker"],
        ["sweeper", "db", "release expired"],
      ],
    },
    walkthrough: [
      { title: "Enter the waiting room", detail: "At on-sale time, users join the waiting room. It admits them at a fixed rate and issues a signed admission token stored in Redis." },
      { title: "Pick a seat", detail: "The admitted user selects seat A12. The Booking Service runs `SET hold:A12 user42 NX EX 600` in Redis. If the key already exists, the seat is taken and the user is told instantly, without touching the database." },
      { title: "Make it durable", detail: "On success it runs `UPDATE seats SET status='HELD', held_by=42, held_until=now()+10min WHERE id='A12' AND status='AVAILABLE'`. One row updated means the hold is confirmed." },
      { title: "Pay", detail: "The user pays within 10 minutes. The Booking Service calls the payment provider with an idempotency key equal to the hold ID." },
      { title: "Confirm", detail: "On payment success it updates the seat to `SOLD` (conditional on still being held by user 42) and publishes BookingConfirmed." },
      { title: "Issue tickets", detail: "The Ticket Issuer consumes the event and emails the ticket. It is idempotent, so a redelivered event does not send two tickets." },
      { title: "Release abandoned holds", detail: "Every 30s the sweeper sets seats with `held_until < now()` back to `AVAILABLE`; the Redis key has already expired by TTL." },
    ],
    cases: [
      { scenario: "Two users click the same seat in the same millisecond", handling: "Only one `SET NX` succeeds. Even if Redis were bypassed, the conditional UPDATE allows exactly one row change." },
      { scenario: "User pays at minute 10:05, after the hold expired", handling: "The final conditional UPDATE to SOLD fails because the seat is no longer held by them. Refund automatically, or re-hold if the seat is still free." },
      { scenario: "Payment provider times out", handling: "Keep the seat HELD and query the payment status using the idempotency key. Never assume failure, or you could release a seat the user paid for." },
      { scenario: "Redis node fails and holds are lost", handling: "The database remains the source of truth: holds are also recorded there, so the conditional update still prevents double booking." },
      { scenario: "Bots grab all seats instantly", handling: "Waiting room tokens, CAPTCHA, per-account and per-card limits enforced inside the same atomic script." },
      { scenario: "A worker holding a distributed lock pauses for 40s", handling: "Its lock expires and another worker takes over with a higher fencing token. The paused worker's stale write is rejected by the token check." },
      { scenario: "Hot row: 50,000 updates/sec to one inventory counter", handling: "Split the counter into N shards (stock:phone:0..9) or keep it in Redis, reconciling with the DB asynchronously." },
    ],
    tradeoffs: [
      { option: "Pessimistic locking", pros: "Simple, strongly correct inside one DB", cons: "Serialises requests; poor throughput on hot rows; deadlock risk" },
      { option: "Optimistic / conditional update", pros: "No locks held; scales well with low conflict", cons: "Many retries or failures under heavy conflict" },
      { option: "Redis atomic gatekeeper", pros: "100k+ ops/sec; shields the DB", cons: "Two sources of state that must be reconciled" },
      { option: "Distributed lock", pros: "Mutual exclusion across services", cons: "Needs fencing for correctness; adds latency and a dependency" },
      { option: "Waiting room / queue", pros: "Protects every downstream system; fair ordering", cons: "Users wait; extra infrastructure and UX work" },
    ],
    interviewQuestions: [
      { question: "How do you prevent overselling the last item?", answer: "Make the check and decrement one atomic operation: `UPDATE inventory SET qty = qty - 1 WHERE sku = ? AND qty > 0`, or `DECR` in Redis with compensation. Zero affected rows means sold out." },
      { question: "Why not just lock the row while the user pays?", answer: "Payment takes minutes. Holding a DB lock that long blocks everyone else and exhausts connections. Use a timed reservation instead." },
      { question: "What is a fencing token and why is it needed?", answer: "An increasing number issued with each lock acquisition. The resource rejects writes with older tokens, so a client that lost its lock (after a pause) cannot corrupt data." },
      { question: "Optimistic or pessimistic: which would you choose?", answer: "Optimistic when conflicts are rare (editing a profile). For a high-contention on-sale, I'd avoid both on the hot path and use admission control plus an atomic Redis gate, with a conditional DB write as the safety net." },
      { question: "How do expired holds get released?", answer: "Redis TTL expires the fast-path key automatically; a sweeper (or delayed message) flips expired DB rows back to AVAILABLE." },
    ],
    keyTakeaways: [
      "Turn check-then-act into one atomic step (conditional update, DECR, Lua).",
      "Never hold locks across slow external calls; use reservations with a TTL.",
      "Distributed locks need fencing tokens if correctness depends on them.",
      "Keep the database as the source of truth even when Redis gates traffic.",
      "At extreme scale, admission control beats any locking strategy.",
    ],
    challenges: [
      {
        id: "seat-map-live",
        title: "Live seat map",
        level: "Intermediate",
        description: "Show every user a seat map that updates within 2 seconds as seats are held and sold.",
        requirements: [
          "Publish seat state changes from the Booking Service",
          "Push updates to clients through a real-time gateway",
          "Serve the initial seat map snapshot from a cache",
        ],
        hints: ["Batch changes per second per event instead of one message per seat.", "Clients apply deltas on top of a versioned snapshot."],
      },
      {
        id: "purchase-limits",
        title: "Per-user purchase limits",
        level: "Beginner",
        description: "Each account may buy at most 4 tickets per event, enforced even if the user opens 10 tabs.",
        requirements: [
          "Store a per-user, per-event counter",
          "Check the limit and hold the seat in one atomic operation",
          "Release the counter when a hold expires",
        ],
        hints: ["A Redis Lua script can check `user:42:event:991` and set the seat hold together."],
      },
      {
        id: "multi-seat-holds",
        title: "Holding several seats together",
        level: "Advanced",
        description: "A family wants 5 adjacent seats. Either all 5 are held or none are.",
        requirements: [
          "Hold multiple seats atomically",
          "Avoid deadlocks when two users want overlapping sets",
          "Roll back partial holds on failure",
        ],
        hints: ["Always acquire seats in a sorted order to avoid deadlocks.", "A single Lua script or one DB transaction with ordered row locks keeps it all-or-nothing."],
      },
      {
        id: "resale-marketplace",
        title: "Ticket resale marketplace",
        level: "Advanced",
        description: "Let buyers resell tickets. A resale listing can be bought by exactly one person, and the original ticket must be invalidated.",
        requirements: [
          "Listing purchase uses the same hold → pay → confirm flow",
          "Transfer ownership atomically and reissue the ticket barcode",
          "Pay out the seller only after the buyer's payment settles",
        ],
        hints: ["Model ownership changes as a ledger of transfers.", "Rotate barcodes so the old ticket stops working at the gate."],
      },
    ],
  },
  {
    id: "long-running-jobs",
    category: "patterns",
    title: "Long-running Jobs and Workflows",
    summary:
      "Work that takes seconds to hours (report exports, video encoding, multi-step orders) must not run inside an HTTP request. Return 202 with a job ID, process on workers with retries and dead-letter queues, and orchestrate multi-step flows as sagas.",
    level: "Intermediate",
    minutes: 21,
    lesson: [
      {
        heading: "1. Why not do it in the request?",
        paragraphs: [
          "Load balancers and gateways time out requests after 30–60 seconds, mobile connections drop, and a server deploy kills in-flight requests. If generating a report takes 4 minutes, the user gets an error even though the server finishes the work, then retries and doubles the load.",
          "The rule of thumb: anything that may take more than ~2 seconds, depends on slow third parties, or must survive crashes belongs in an **asynchronous job**.",
        ],
      },
      {
        heading: "2. The async job pattern",
        code: {
          language: "http",
          content: `POST /reports        { "type": "sales", "month": "2026-09" }
202 Accepted         { "jobId": "job_7f3", "status": "PENDING" }
                     Location: /jobs/job_7f3

GET /jobs/job_7f3    → { "status": "RUNNING", "progress": 0.45 }
GET /jobs/job_7f3    → { "status": "SUCCEEDED", "resultUrl": "https://cdn.../report.xlsx?sig=..." }`,
        },
        bullets: [
          "The API validates input, writes a job row (`PENDING`), enqueues a message, and responds in milliseconds.",
          "Workers pull messages, run the job, update status and progress, and store the output in object storage.",
          "Clients poll the status endpoint, or receive a webhook / WebSocket / email when it finishes.",
        ],
      },
      {
        heading: "3. Queues, visibility timeouts and heartbeats",
        paragraphs: [
          "With SQS-style queues, a received message becomes invisible for a **visibility timeout** (e.g. 5 minutes). If the worker deletes it, the job is done; if the worker crashes, the message reappears and another worker retries. Long jobs must **extend the timeout (heartbeat)** periodically, or the message reappears while still being processed and runs twice.",
          "The job row should also record `attempt`, `worker_id` and `heartbeat_at`, so a watchdog can detect stuck jobs whose worker vanished.",
        ],
      },
      {
        heading: "4. Retries, backoff and dead-letter queues",
        paragraphs: [
          "Transient failures (timeouts, 503s, deadlocks) deserve retries; permanent failures (invalid input, missing file) do not. Retry with **exponential backoff and jitter** (1s, 2s, 4s, 8s… ± random) so a recovering dependency is not hammered by synchronized retries.",
          "After N attempts (say 5), move the message to a **dead-letter queue (DLQ)**, mark the job `FAILED`, and alert. Engineers inspect the DLQ, fix the bug, and **redrive** the messages back to the main queue.",
        ],
        callout: {
          kind: "warning",
          text: "A poison message (one that always crashes the worker) without a DLQ will be retried forever, blocking capacity and possibly the whole partition in ordered queues.",
        },
      },
      {
        heading: "5. Idempotency: assume everything runs twice",
        paragraphs: [
          "Queues deliver **at least once**. Retries, redrives and visibility-timeout races mean a job can execute more than once, so side effects must be idempotent:",
        ],
        bullets: [
          "Write outputs to deterministic keys (`reports/job_7f3.xlsx`) so re-runs overwrite instead of duplicating.",
          "Guard state transitions with conditional updates (`UPDATE jobs SET status='SUCCEEDED' WHERE id=? AND status='RUNNING'`).",
          "Pass idempotency keys to external APIs (payments, emails) so they deduplicate repeats.",
          "Accept duplicate client submissions with an `Idempotency-Key` header that maps to the same job.",
        ],
      },
      {
        heading: "6. Multi-step workflows and sagas",
        paragraphs: [
          "An order that must reserve inventory, charge a card, book a courier and send a confirmation spans several services and can take hours. You cannot wrap it in one database transaction. A **saga** breaks it into steps, each with a **compensating action** (release inventory, refund card) that runs if a later step fails.",
        ],
        table: {
          headers: ["Approach", "How it works", "Good for"],
          rows: [
            ["Choreography", "Each service reacts to events and emits the next one", "Short flows with 2–3 steps and few failure paths"],
            ["Orchestration", "A central orchestrator calls each step and tracks state", "Long flows with branching, timeouts and compensation"],
            ["Workflow engine (Temporal, Step Functions)", "Durable orchestration code: state, retries and timers persisted for you", "Complex business processes lasting minutes to months"],
          ],
        },
      },
      {
        heading: "7. Scheduling, priorities and scaling",
        paragraphs: [
          "Cron-like jobs (nightly billing) should be emitted by a **scheduler** into the same queue, so they get the same retries and observability. Use separate queues for priorities (interactive exports vs. nightly batch) so batch floods do not delay users. Autoscale workers on **queue depth and age of the oldest message**, not CPU.",
        ],
      },
    ],
    architecture: {
      caption:
        "The Jobs API records the job and enqueues it, returning 202 immediately. Workers process with retries; outputs go to object storage; failures land in a DLQ with alerting and redrive. A scheduler feeds recurring jobs into the same queue.",
      nodes: [
        { id: "client", kind: "client", label: "Dashboard User", x: 0, y: 140 },
        { id: "cron", kind: "scheduler", label: "Scheduler", x: 260, y: -20 },
        { id: "api", kind: "service", label: "Jobs API", x: 260, y: 140 },
        { id: "jobsdb", kind: "sql", label: "Job Store", x: 520, y: -25 },
        { id: "queue", kind: "queue", label: "Job Queue", x: 520, y: 140 },
        { id: "workers", kind: "worker", label: "Worker Pool", x: 800, y: 140 },
        { id: "results", kind: "storage", label: "Results (S3)", x: 1080, y: 140 },
        { id: "notify", kind: "external", label: "Webhook / Email", x: 1080, y: -20 },
        { id: "dlq", kind: "queue", label: "Dead-letter Queue", x: 800, y: 320 },
        { id: "monitor", kind: "monitoring", label: "Alerts + Metrics", x: 1080, y: 320 },
      ],
      edges: [
        ["client", "api", "POST → 202 + id"],
        ["api", "jobsdb", "status=PENDING"],
        ["api", "queue", "enqueue"],
        ["cron", "queue", "recurring jobs"],
        ["queue", "workers", "pull + lease"],
        ["workers", "jobsdb", "progress"],
        ["workers", "results", "upload output"],
        ["workers", "notify", "job done"],
        ["workers", "dlq", "after 5 failures"],
        ["dlq", "monitor", "alert"],
        ["dlq", "queue", "redrive"],
      ],
    },
    walkthrough: [
      { title: "Submit", detail: "The user requests a sales report. The Jobs API validates input, inserts a `PENDING` job row (deduplicated by Idempotency-Key), enqueues `{jobId}`, and returns `202` with the job ID." },
      { title: "Lease", detail: "A worker receives the message, which becomes invisible for 5 minutes. The worker marks the job `RUNNING` with a conditional update and records its ID and attempt number." },
      { title: "Process with heartbeats", detail: "While generating the report, the worker updates progress in the Job Store and extends the message visibility every minute." },
      { title: "Store output", detail: "It uploads `reports/job_7f3.xlsx` to the results bucket, marks the job `SUCCEEDED`, and deletes the queue message." },
      { title: "Notify", detail: "It triggers a webhook or email containing a short-lived signed download URL; the UI polling `GET /jobs/{id}` sees the new status too." },
      { title: "Handle failure", detail: "On a transient error the message returns to the queue with backoff. After 5 attempts it moves to the DLQ, the job is marked `FAILED`, and an alert fires." },
      { title: "Recurring jobs", detail: "The scheduler enqueues nightly jobs into the same queue, so they share retries, DLQ handling and dashboards." },
    ],
    cases: [
      { scenario: "Worker crashes halfway through a job", handling: "It stops heartbeating, the visibility timeout lapses, and another worker picks the message up. Deterministic output keys make the re-run safe." },
      { scenario: "Job is slower than the visibility timeout", handling: "Workers extend visibility while running. Without that, a second worker would start the same job; the conditional status update stops the duplicate from overwriting results." },
      { scenario: "User clicks Export three times", handling: "The client sends the same Idempotency-Key, so the API returns the existing job ID instead of creating three jobs." },
      { scenario: "A message always crashes the worker", handling: "After max attempts it moves to the DLQ instead of looping forever; engineers inspect, fix and redrive." },
      { scenario: "Downstream API is down for 20 minutes", handling: "Exponential backoff with jitter spreads retries out; a circuit breaker pauses calls so the queue simply grows and drains when the dependency recovers." },
      { scenario: "A nightly batch floods the queue with 2M jobs", handling: "Interactive jobs use a separate high-priority queue and worker pool, so users are not stuck behind the batch." },
      { scenario: "User cancels a running job", handling: "Set `status=CANCEL_REQUESTED`; workers check it between steps and stop gracefully, running compensations if needed." },
      { scenario: "Saga step fails after payment succeeded", handling: "The orchestrator runs compensating actions in reverse order (refund, release inventory) and marks the order failed." },
    ],
    tradeoffs: [
      { option: "Client polling", pros: "Simple; works everywhere; stateless", cons: "Wasted requests; latency equals the polling interval" },
      { option: "Webhooks / push", pros: "Immediate; no wasted calls", cons: "Receivers must be reachable; needs retries and signature verification" },
      { option: "Choreographed saga", pros: "Loose coupling; no central component", cons: "Hard to see and debug the whole flow; cyclic event chains" },
      { option: "Workflow engine", pros: "Durable state, timers and retries built in; readable flow code", cons: "New infrastructure to run; deterministic-code constraints" },
    ],
    interviewQuestions: [
      { question: "What should the API return for a 5-minute job?", answer: "202 Accepted with a job ID and a status URL. The client polls or receives a callback when it completes." },
      { question: "How do you avoid processing a job twice?", answer: "You can't fully avoid it with at-least-once queues, so make processing idempotent: deterministic outputs, conditional state transitions, and idempotency keys for external side effects." },
      { question: "What is a dead-letter queue for?", answer: "It isolates messages that keep failing after N retries, so they stop consuming capacity, can be investigated, and can be replayed after a fix." },
      { question: "How do you scale workers?", answer: "Autoscale on queue depth and the age of the oldest message. CPU is a poor signal for IO-bound jobs." },
      { question: "How do you implement a distributed transaction across services?", answer: "Use a saga: a sequence of local transactions with compensating actions, orchestrated by a coordinator or a workflow engine, instead of two-phase commit." },
    ],
    keyTakeaways: [
      "Long work goes async: 202 + job ID + status endpoint.",
      "Queues are at-least-once, so every worker must be idempotent.",
      "Retry transient errors with exponential backoff and jitter; park poison messages in a DLQ.",
      "Use heartbeats or visibility extensions for long jobs, and watchdogs for stuck ones.",
      "Multi-step business flows are sagas with compensations, best run on a workflow engine.",
    ],
    challenges: [
      {
        id: "progress-streaming",
        title: "Live progress bar",
        level: "Beginner",
        description: "Show a progress bar that updates every second without the client hammering the status endpoint.",
        requirements: [
          "Workers publish progress events",
          "Push progress to the browser via SSE or WebSocket",
          "Fall back to polling if the stream disconnects",
        ],
        hints: ["Throttle progress events to one per second per job.", "SSE is enough: progress only flows server → client."],
      },
      {
        id: "order-saga",
        title: "Order fulfilment saga",
        level: "Advanced",
        description: "Extend the platform to run an order workflow: reserve stock, charge payment, book delivery, send confirmation, with compensation on failure.",
        requirements: [
          "An orchestrator or workflow engine that tracks each step",
          "A compensating action for every step that changes state",
          "Timeouts: cancel the order if payment is not confirmed in 15 minutes",
          "Idempotent calls to each downstream service",
        ],
        hints: ["Temporal or AWS Step Functions persist workflow state for you.", "Compensations run in reverse order of completed steps."],
      },
      {
        id: "multi-tenant-fairness",
        title: "Fair scheduling across tenants",
        level: "Intermediate",
        description: "One big customer submits 500,000 jobs and starves everyone else. Make sure every tenant gets a fair share of workers.",
        requirements: [
          "Per-tenant queues or partitions",
          "A scheduler that round-robins (or weights) across tenants",
          "Per-tenant concurrency limits and metrics",
        ],
        hints: ["Weighted fair queuing: pick the next tenant, then its oldest job.", "Expose queue depth per tenant on the monitoring dashboard."],
      },
      {
        id: "cron-at-scale",
        title: "Distributed cron for 1M schedules",
        level: "Advanced",
        description: "Customers create their own schedules (\"every Monday 9am in my timezone\"). Run 1M schedules reliably, exactly when due.",
        requirements: [
          "Store schedules with their next run time, indexed for range scans",
          "Partition the scan across scheduler instances without double-firing",
          "Enqueue due jobs into the existing queue with idempotency keys",
        ],
        hints: ["Index on `next_run_at`; each scheduler owns a hash range of schedule IDs.", "Use `scheduleId + scheduledTime` as the idempotency key."],
      },
    ],
  },
];
