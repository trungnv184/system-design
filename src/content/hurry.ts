import type { Topic } from "./types";

export const hurryTopics: Topic[] = [
  {
    id: "introduction",
    category: "hurry",
    title: "What a System Design Interview Really Tests",
    summary:
      "Interviewers grade how you turn a vague prompt into a working, scalable system and how you reason about trade-offs, not whether you memorized Netflix's architecture.",
    level: "Beginner",
    minutes: 15,
    lesson: [
      {
        heading: "1. The format",
        paragraphs: [
          "A system design round is usually **45–60 minutes** with a single, open-ended prompt such as \"Design Instagram\" or \"Design a rate limiter\". There is no single correct answer. The interviewer plays a mix of product manager and senior colleague: they answer questions about scope, push back on choices, and steer you towards the parts they care about.",
          "Unlike a coding round, nothing compiles. Your output is a **diagram plus a conversation**. That means communication is not a soft extra; it is the medium through which every other skill is judged.",
        ],
      },
      {
        heading: "2. The four things you are graded on",
        table: {
          headers: ["Dimension", "What a strong signal looks like", "What a weak signal looks like"],
          rows: [
            ["Problem navigation", "Asks focused questions, writes down functional and non-functional requirements, scopes out extras", "Starts drawing boxes in minute one; solves a different problem than the one asked"],
            ["Solution design", "A complete end-to-end design where every requirement maps to a component and a data flow", "Disconnected boxes; no idea how a request actually travels through the system"],
            ["Technical depth", "Goes deep on 1–2 hard parts (consistency, hot keys, failure) with numbers and alternatives", "Name-drops Kafka and Cassandra without explaining why or how they behave"],
            ["Communication", "Narrates reasoning, checks in, adapts when the interviewer hints", "Long silences, or defends a weak choice instead of reconsidering"],
          ],
        },
      },
      {
        heading: "3. How expectations change by level",
        bullets: [
          "**Mid-level (L4 / SDE II):** a working, reasonable design. You cover the main flows and can answer follow-ups when prompted. The interviewer may drive the deep dives.",
          "**Senior (L5):** you drive the conversation. You find the bottlenecks yourself, quantify them, and compare at least two solutions for each hard part. Expect probing on failure modes.",
          "**Staff (L6+):** everything above, plus judgment about what *not* to build, operational concerns (deployments, migrations, observability, cost), and how the design evolves over years and teams.",
        ],
        callout: {
          kind: "tip",
          text: "Ask your recruiter which level you are being calibrated for. The same answer can be a strong hire at L4 and a no-hire at L6 because the senior bar expects you to lead the deep dives without being asked.",
        },
      },
      {
        heading: "4. The reference architecture most answers start from",
        paragraphs: [
          "Almost every web-scale design is a variation of one baseline: clients resolve DNS, static content comes from a **CDN**, dynamic requests hit a **load balancer** in front of **stateless app servers**, hot reads come from a **cache**, durable state lives in a **primary database with read replicas**, slow work goes through a **queue to workers**, and large files live in **object storage**.",
          "Learn this baseline until you can draw it in two minutes. Then each problem becomes: *which parts of this baseline are under pressure, and what do we change?* A chat app stresses the connection layer; a flash sale stresses the write path; a news feed stresses fan-out.",
        ],
      },
      {
        heading: "5. Common failure modes",
        bullets: [
          "**Jumping to the solution.** Drawing Kafka before you know whether the system has 100 or 100 million users.",
          "**Over-engineering.** Sharding a database that comfortably fits on one machine. Interviewers reward the simplest design that meets the requirements.",
          "**Buzzword architecture.** Listing technologies without explaining the access pattern that justifies them.",
          "**Ignoring the non-functional requirements.** Latency, availability and consistency targets are what make the deep dives meaningful.",
          "**Running out of time.** Spending 25 minutes on requirements and API, leaving no time for the deep dive where senior signal is earned.",
          "**Not handling failure.** Never asking \"what happens when this component dies?\"",
        ],
        callout: {
          kind: "warning",
          text: "The most common rejection reason for experienced engineers is not a wrong answer. It is a shallow answer: a correct-looking diagram with no evidence of depth on any single part.",
        },
      },
      {
        heading: "6. How to use this site",
        paragraphs: [
          "Each topic has a **lesson** (this page), a **foundation architecture** that covers the main cases, a walkthrough of how requests flow, edge cases, trade-offs and interview questions. Read the lesson, then open the **practice canvas**: it starts with the foundation design already drawn.",
          "Pick a **feature challenge** and extend the foundation yourself, for example adding multi-region support or real-time analytics. Your drawing is saved automatically in this browser. Export it from the canvas menu if you want to keep it.",
        ],
      },
    ],
    architecture: {
      caption:
        "The baseline most designs grow from: edge (DNS, CDN), a stateless app tier behind a load balancer, cache + primary/replica database, async workers via a queue, and object storage for files.",
      nodes: [
        { id: "client", kind: "client", label: "Browser / App", x: 0, y: 210 },
        { id: "dns", kind: "dns", x: 260, y: 0 },
        { id: "lb", kind: "lb", x: 260, y: 195 },
        { id: "cdn", kind: "cdn", label: "CDN (static)", x: 260, y: 420 },
        { id: "app1", kind: "service", label: "App Server 1", x: 520, y: 140 },
        { id: "app2", kind: "service", label: "App Server 2", x: 520, y: 300 },
        { id: "cache", kind: "cache", label: "Redis Cache", x: 800, y: 0 },
        { id: "db", kind: "sql", label: "Primary DB", x: 800, y: 160 },
        { id: "replica", kind: "sql", label: "Read Replica", x: 1060, y: 160 },
        { id: "queue", kind: "queue", label: "Job Queue", x: 800, y: 320 },
        { id: "worker", kind: "worker", label: "Background Worker", x: 1060, y: 320 },
        { id: "storage", kind: "storage", label: "Object Storage", x: 800, y: 460 },
      ],
      edges: [
        ["client", "dns", "resolve"],
        ["client", "lb", "HTTPS API"],
        ["client", "cdn", "static assets"],
        ["cdn", "storage", "origin fetch"],
        ["lb", "app1"],
        ["lb", "app2"],
        ["app1", "cache", "hot reads"],
        ["app1", "db", "reads + writes"],
        ["db", "replica", "replicate"],
        ["app2", "queue", "enqueue job"],
        ["queue", "worker"],
        ["worker", "storage", "write files"],
      ],
    },
    walkthrough: [
      { title: "Resolve the name", detail: "The client asks DNS for `app.example.com`. DNS returns the load balancer's address (or the nearest region's address with GeoDNS). Results are cached by TTL, so this is rare per user." },
      { title: "Static content from the edge", detail: "HTML shells, JavaScript, CSS and images come from the CDN. On a miss, the CDN fetches from object storage (the origin) and caches the file at the edge for later users." },
      { title: "Dynamic request", detail: "API calls go to the load balancer, which health-checks the app servers and forwards each request to a healthy one. Because app servers are stateless, any of them can serve any user." },
      { title: "Read path", detail: "The app server first checks Redis. On a hit it responds in about a millisecond; on a miss it queries the database (a read replica for non-critical reads), then populates the cache." },
      { title: "Write path", detail: "Writes go to the primary database inside a transaction. The primary streams changes to replicas asynchronously, so replicas can lag by milliseconds to seconds." },
      { title: "Slow work goes async", detail: "Anything slow (sending email, resizing images, generating reports) is put on a queue. The API responds immediately and a worker processes the job, writing outputs to object storage." },
    ],
    cases: [
      { scenario: "An app server crashes", handling: "The load balancer's health check fails within seconds and it stops routing to that instance. No user state is lost because sessions live in Redis or a signed token, not in server memory." },
      { scenario: "Traffic suddenly doubles", handling: "Add app server instances behind the load balancer (auto-scaling on CPU or request rate). The cache absorbs most of the extra reads, protecting the database." },
      { scenario: "The primary database fails", handling: "A replica is promoted to primary (automatic failover takes ~30 seconds on managed databases). Writes fail briefly; asynchronous replication may lose the last few hundred milliseconds of writes." },
      { scenario: "A user reads their own write from a lagging replica", handling: "Route that user's reads to the primary for a few seconds after a write (read-your-writes), or read critical data like account settings from the primary always." },
      { scenario: "The cache is flushed or restarted", handling: "Every request becomes a cache miss and hits the database (a cold cache). Warm the cache gradually, add request coalescing, and size the database to survive a few minutes of full load." },
      { scenario: "A background job fails halfway", handling: "The queue redelivers the message after a visibility timeout. Workers must be idempotent; after N failures the message goes to a dead-letter queue for inspection." },
      { scenario: "A huge file upload", handling: "Clients upload directly to object storage with a presigned URL, so gigabytes of data never pass through the app servers." },
    ],
    tradeoffs: [
      { option: "Vertical scaling (bigger machine)", pros: "No code changes; one machine is simple to operate and reason about", cons: "Hard ceiling, expensive at the top end, and still a single point of failure" },
      { option: "Horizontal scaling (more machines)", pros: "Near-linear capacity growth and built-in redundancy", cons: "Requires stateless services, load balancing and harder data-tier work" },
      { option: "Cache in front of the database", pros: "Sub-millisecond reads and a much lighter database", cons: "Stale data and invalidation complexity; another system to operate" },
      { option: "Synchronous vs async processing", pros: "Async keeps API latency low and absorbs spikes", cons: "Eventual completion, harder debugging, and the need for idempotent workers" },
    ],
    interviewQuestions: [
      { question: "Why must app servers be stateless to scale horizontally?", answer: "If a server stores session or upload state in memory, the next request from that user must hit the same server (sticky sessions), which breaks even load distribution and loses data on a crash. Moving state to Redis, a database or a signed token lets any server handle any request." },
      { question: "When would you not add a cache?", answer: "When reads are not repeated (each key read once), when data must be strongly consistent on every read (account balances), or when the database already meets the latency target. A cache adds staleness and operational cost." },
      { question: "What is the first thing to break as this baseline grows?", answer: "Usually the primary database: writes cannot be spread across replicas. Mitigations, in order: cache reads, add replicas, optimize queries and indexes, move slow work to queues, and only then shard or switch stores." },
      { question: "How is a mid-level answer different from a senior one for the same prompt?", answer: "Both should reach a working design. The senior candidate drives: they identify the bottleneck themselves, back it with estimates, compare alternatives, and discuss failure handling without being asked." },
      { question: "Why put a queue between the API and the workers instead of calling them directly?", answer: "The queue decouples producers from consumers: the API stays fast, spikes are buffered, workers can scale independently, and failed jobs are retried instead of lost." },
    ],
    keyTakeaways: [
      "You are graded on navigation, design, depth and communication; depth is where senior signal is earned.",
      "Know the baseline architecture cold, then ask which part each problem stresses.",
      "Prefer the simplest design that meets the stated requirements and say why you did not add more.",
      "Always discuss what happens when a component fails.",
      "Budget your time so that at least 10 minutes are left for deep dives.",
    ],
    challenges: [
      {
        id: "multi-region",
        title: "Go multi-region",
        level: "Advanced",
        description: "Users in Europe and Asia complain about 300ms latency. Extend the baseline to run in two regions and survive a full region outage.",
        requirements: [
          "Duplicate the app tier and cache in a second region",
          "Choose how the database replicates across regions and where writes go",
          "Add GeoDNS or anycast routing to send users to the nearest healthy region",
          "Describe what happens to in-flight writes when the primary region fails",
        ],
        hints: ["Single-primary with cross-region read replicas is the simplest correct answer.", "Promoting a remote replica means accepting some data loss with async replication; say how much."],
      },
      {
        id: "observability",
        title: "Add observability",
        level: "Intermediate",
        description: "The on-call engineer cannot tell why the site is slow. Add metrics, logs and tracing so every request can be followed end to end.",
        requirements: [
          "A monitoring component that receives metrics from every tier",
          "Distributed tracing with a request ID propagated from the load balancer",
          "Alerts on the four golden signals: latency, traffic, errors, saturation",
        ],
        hints: ["Propagate a trace ID in an HTTP header and include it in every log line.", "Alert on symptoms (p99 latency, error rate), not on causes like CPU."],
      },
      {
        id: "auth",
        title: "Add login and sessions",
        level: "Beginner",
        description: "Add user accounts without breaking statelessness of the app servers.",
        requirements: [
          "An auth service that issues tokens after login",
          "App servers validate tokens without calling a central service on every request",
          "A way to revoke a stolen session",
        ],
        hints: ["Short-lived JWT access tokens plus refresh tokens stored server-side.", "Revocation: keep a small deny-list in Redis checked on each request."],
      },
      {
        id: "search",
        title: "Add full-text search",
        level: "Intermediate",
        description: "Product wants a search box over all user content. Add search without slowing down writes to the primary database.",
        requirements: [
          "A search index separate from the primary database",
          "An asynchronous pipeline that keeps the index in sync",
          "A clear statement of how stale search results may be",
        ],
        hints: ["Change data capture (CDC) from the database into a queue, consumed by an indexer.", "A few seconds of staleness is normally acceptable for search."],
      },
    ],
  },
  {
    id: "delivery-framework",
    category: "hurry",
    title: "The 45-Minute Delivery Framework",
    summary:
      "Requirements → core entities → API → high-level design → deep dives. A repeatable structure, a time budget, and the numbers you need for quick estimates.",
    level: "Beginner",
    minutes: 20,
    lesson: [
      {
        heading: "1. Why you need a framework",
        paragraphs: [
          "Open-ended prompts invite rambling. A fixed structure keeps you moving, makes sure you never forget a whole category (like the API), and shows the interviewer you can lead an ambiguous discussion. It also frees your attention for the hard part: the deep dives.",
          "Throughout this lesson we apply the framework to one example: **Design a movie ticket booking system** (think Fandango or BookMyShow).",
        ],
      },
      {
        heading: "2. The time budget",
        table: {
          headers: ["Step", "Time", "Output on the whiteboard"],
          rows: [
            ["1. Requirements", "~5 min", "3–5 functional requirements, 3–5 non-functional requirements with numbers"],
            ["2. Core entities", "~2 min", "A list of the main nouns: Movie, Theater, Showtime, Seat, Booking, User"],
            ["3. API", "~5 min", "4–6 endpoints with inputs and outputs"],
            ["4. High-level design", "~10–15 min", "Boxes and arrows that satisfy every functional requirement"],
            ["5. Deep dives", "~10–15 min", "Changes to the design that meet the non-functional requirements"],
            ["Wrap-up / questions", "~3 min", "Summary of trade-offs and what you would do next"],
          ],
        },
        callout: {
          kind: "tip",
          text: "Glance at the clock at the end of each step. If you are past 20 minutes and still on the API, cut short and move to the design.",
        },
      },
      {
        heading: "3. Step 1: Requirements",
        paragraphs: [
          "**Functional requirements** are \"users should be able to…\" statements. **Non-functional requirements** are qualities: scale, latency, availability, consistency, durability. Write both down; the non-functional list is your agenda for the deep dives.",
        ],
        bullets: [
          "**Functional (booking example):** users can search movies and showtimes; view the seat map for a showtime; reserve seats and pay; receive a ticket.",
          "**Non-functional:** no double-booking of a seat (strong consistency on booking); seat map loads in < 200ms; handle 10× spikes when a blockbuster opens; 99.9% availability for browsing.",
          "**Out of scope:** reviews, recommendations, theater admin tools.",
        ],
        callout: {
          kind: "warning",
          text: "Do not ask twenty questions. Propose sensible requirements yourself and ask the interviewer to confirm: \"I'll assume 10M daily users and peak traffic at premieres. Does that sound right?\"",
        },
      },
      {
        heading: "4. Steps 2 and 3: Entities and API",
        paragraphs: [
          "List entities quickly; you will refine the schema later when it matters. Then define the API, which forces you to think about what the client actually needs. Keep it RESTful and take the user's identity from the auth token, not from the request body.",
        ],
        code: {
          language: "http",
          content: `GET  /movies?city=hcm&date=2026-11-01        → [Movie with showtimes]
GET  /showtimes/{id}/seats                    → seat map with status (free / held / booked)
POST /bookings   { showtimeId, seatIds[] }    → 201 { bookingId, holdExpiresAt }
POST /bookings/{id}/payment  { token }        → 200 { status: "confirmed" }
GET  /bookings/{id}                           → booking with ticket QR code`,
        },
      },
      {
        heading: "5. Step 4: High-level design",
        paragraphs: [
          "Walk through each functional requirement in order and add only the components it needs. Narrate the data flow as you draw: \"the client calls the API gateway, which routes search to the Movie Service, which reads showtimes from cache…\" Resist optimizing yet; get a complete, correct design on the board first.",
          "For booking, the core idea is a **two-phase reservation**: first *hold* the seats for 10 minutes, then *confirm* them after payment. The hold prevents two users from paying for the same seat.",
        ],
      },
      {
        heading: "6. Step 5: Deep dives",
        paragraphs: [
          "Go back to the non-functional list and stress-test the design against each item. This is where you show depth: name the problem, quantify it, offer two solutions, pick one and justify it.",
        ],
        bullets: [
          "**No double-booking:** the hold is `SET seat:{showtime}:{seat} {user} NX EX 600` in Redis, so only one user can win the key. The final booking uses a database transaction with a unique constraint on `(showtime_id, seat_id)` as the safety net.",
          "**Premiere spikes:** cache seat maps with a 1–2 second TTL; put a virtual waiting room in front of booking for the hottest showtimes.",
          "**Expired holds:** Redis TTL frees the seat automatically; a sweeper job cleans up abandoned bookings in the database.",
        ],
      },
      {
        heading: "7. Back-of-the-envelope cheat sheet",
        paragraphs: ["Memorize a handful of numbers. Use them only when an estimate changes a decision, such as whether data fits on one machine or whether a cache is needed."],
        table: {
          headers: ["Operation / quantity", "Approximate value"],
          rows: [
            ["L1 cache / main memory reference", "1 ns / 100 ns"],
            ["Read 1 MB sequentially from memory", "~10 µs"],
            ["SSD random read", "~100 µs"],
            ["Round trip within a data center", "~0.5 ms"],
            ["Redis GET over the network", "~1 ms"],
            ["Indexed database query", "1–10 ms"],
            ["Round trip US ↔ Europe", "~80–150 ms"],
            ["Seconds per day", "86,400 (round to 100,000)"],
            ["1M requests/day", "≈ 12 requests/second"],
            ["One app server (simple API)", "1,000–10,000 requests/second"],
            ["One Postgres primary", "~5,000–20,000 simple writes/second"],
            ["One Redis node", "~100,000+ operations/second"],
          ],
        },
      },
      {
        heading: "8. Driving the conversation",
        bullets: [
          "**Signpost:** \"I'll spend five minutes on requirements, then sketch the API.\" The interviewer always knows where you are.",
          "**Think out loud,** especially when choosing between options.",
          "**Check in at transitions:** \"Before I go deeper, is there an area you'd like me to focus on?\"",
          "**Treat hints as gifts.** If the interviewer asks \"what if two users click at the same time?\", that is the deep dive they want.",
          "**Close with trade-offs:** summarize what you optimized for and what you would revisit with more time.",
        ],
      },
    ],
    architecture: {
      caption:
        "Worked example: movie ticket booking. Browsing is cached and highly available; booking uses a Redis seat hold with TTL plus a database transaction so a seat can never be sold twice.",
      nodes: [
        { id: "client", kind: "mobile", label: "Web / Mobile App", x: 0, y: 210 },
        { id: "gateway", kind: "gateway", x: 260, y: 210 },
        { id: "auth", kind: "auth", x: 260, y: 360 },
        { id: "movie", kind: "service", label: "Movie Service", x: 520, y: 60 },
        { id: "booking", kind: "service", label: "Booking Service", x: 520, y: 210 },
        { id: "payment", kind: "external", label: "Payment Provider", x: 520, y: 380 },
        { id: "cache", kind: "cache", label: "Showtime Cache", x: 800, y: 0 },
        { id: "db", kind: "sql", label: "PostgreSQL", x: 800, y: 140 },
        { id: "hold", kind: "cache", label: "Seat Holds (TTL)", x: 800, y: 280 },
        { id: "queue", kind: "queue", label: "Booking Events", x: 800, y: 420 },
        { id: "sweeper", kind: "scheduler", label: "Hold Sweeper", x: 1060, y: 280 },
        { id: "worker", kind: "worker", label: "Ticket Worker", x: 1060, y: 420 },
      ],
      edges: [
        ["client", "gateway"],
        ["gateway", "auth", "verify token"],
        ["gateway", "movie", "GET /movies"],
        ["gateway", "booking", "POST /bookings"],
        ["movie", "cache", "seat maps"],
        ["movie", "db"],
        ["booking", "hold", "SET NX EX 600"],
        ["booking", "db", "transaction"],
        ["booking", "payment", "charge"],
        ["booking", "queue", "confirmed"],
        ["queue", "worker", "email ticket"],
        ["sweeper", "hold", "release expired"],
        ["sweeper", "db", "cleanup"],
      ],
    },
    walkthrough: [
      { title: "Browse", detail: "The app calls `GET /movies?city=…`. The gateway authenticates the request and routes it to the Movie Service, which serves showtimes from the cache and falls back to PostgreSQL." },
      { title: "Open the seat map", detail: "`GET /showtimes/{id}/seats` returns each seat's status. The Movie Service combines booked seats (database) with held seats (Redis) and caches the result for 1–2 seconds." },
      { title: "Hold seats", detail: "`POST /bookings` makes the Booking Service run `SET NX EX 600` for each seat. If any key already exists, it releases the ones it took and returns 409 so the user picks again." },
      { title: "Create a pending booking", detail: "With all holds acquired, it inserts a booking row with status `pending` and `hold_expires_at = now + 10 min`." },
      { title: "Pay", detail: "The client submits a payment token. The Booking Service charges the payment provider with an idempotency key equal to the booking ID." },
      { title: "Confirm atomically", detail: "On success, one transaction inserts rows into `booked_seats` (unique on showtime + seat) and marks the booking `confirmed`. The Redis holds are then deleted." },
      { title: "Deliver the ticket", detail: "A `BookingConfirmed` event goes on the queue; the Ticket Worker generates the QR code and emails it. The sweeper periodically cancels pending bookings whose holds expired." },
    ],
    cases: [
      { scenario: "Two users select the same seat at the same moment", handling: "Only one `SET NX` succeeds; the other gets 409 and a refreshed seat map. The unique constraint on `(showtime_id, seat_id)` is the final guarantee even if Redis misbehaves." },
      { scenario: "The user never pays", handling: "The Redis key expires after 10 minutes and the seat shows as free again. The sweeper marks the pending booking `expired`." },
      { scenario: "Payment succeeds but the confirm transaction fails", handling: "Retry the confirm with the same booking ID. If the seat was lost (hold expired just before), refund automatically; a reconciliation job compares payments against bookings daily." },
      { scenario: "The client retries POST /payment after a timeout", handling: "The idempotency key (booking ID) makes the provider return the original result, so the user is never charged twice." },
      { scenario: "A blockbuster premiere causes a 20× spike", handling: "Seat maps are served from a short-TTL cache; a virtual waiting room admits users to booking in batches so Redis and the database stay within capacity." },
      { scenario: "Redis fails", handling: "Booking falls back to row-level locks in PostgreSQL (`SELECT … FOR UPDATE` on seat rows). Slower, but still correct; browsing is unaffected." },
      { scenario: "Seat map shows a seat as free that was just held", handling: "Acceptable for a second or two thanks to cache TTL. The hold step is the source of truth and rejects the attempt cleanly." },
    ],
    tradeoffs: [
      { option: "Redis hold with TTL", pros: "Fast, automatic expiry, takes contention off the database", cons: "Another system in the critical path; needs a DB constraint as a safety net" },
      { option: "Database row locks only", pros: "One source of truth, strong consistency, simplest to reason about", cons: "Lock contention at premieres; holds need a separate expiry job" },
      { option: "Short-TTL cached seat maps", pros: "Protects the database during spikes; fast page loads", cons: "Users may briefly see a seat as available that is already held" },
      { option: "Virtual waiting room", pros: "Smooths extreme spikes and keeps the system fair", cons: "Worse user experience and extra infrastructure" },
    ],
    interviewQuestions: [
      { question: "Why write non-functional requirements down before designing?", answer: "They decide the deep dives. \"No double-booking\" leads to the hold and transaction design; \"10× spikes\" leads to caching and a waiting room. Without them you have no criteria for choosing between options." },
      { question: "Why define the API before the high-level design?", answer: "The API is the contract with the client. Writing it first forces you to understand the actual operations and their inputs, so the design serves real requests instead of an imagined one." },
      { question: "When should you do capacity estimates?", answer: "When the result changes a decision: for example to show data fits on one database, or that a hot path needs a cache. Estimating everything up front wastes time and rarely impresses." },
      { question: "How would you guarantee a seat is never sold twice?", answer: "A unique constraint on `(showtime_id, seat_id)` in the booked-seats table enforces it at the database level. Redis holds reduce contention and give a good user experience, but the constraint is the guarantee." },
      { question: "What do you do if you realize mid-interview that your design is wrong?", answer: "Say so and fix it: \"This won't handle concurrent bookings; let me revise.\" Interviewers value course correction far more than stubbornly defending a flawed choice." },
    ],
    keyTakeaways: [
      "Follow the same five steps every time: requirements, entities, API, high-level design, deep dives.",
      "Functional requirements shape the high-level design; non-functional requirements shape the deep dives.",
      "Keep a clock in mind and protect at least 10 minutes for deep dives.",
      "Estimate only when it changes a decision, using a small set of memorized numbers.",
      "Lead the conversation: signpost, think aloud, and treat hints as the interviewer's agenda.",
    ],
    challenges: [
      {
        id: "waiting-room",
        title: "Virtual waiting room for premieres",
        level: "Advanced",
        description: "Tickets for a blockbuster go on sale at 10:00 and 2 million users arrive in the first minute. Add a fair queue in front of booking.",
        requirements: [
          "A waiting room service that issues queue positions",
          "Admission tokens that let a batch of users into the booking flow",
          "The booking service rejects requests without a valid admission token",
          "Users see their position and estimated wait time",
        ],
        hints: ["Store the queue as a Redis sorted set scored by arrival time.", "Admit users at the rate the booking path can sustain, e.g. 2,000 per minute."],
      },
      {
        id: "group-booking",
        title: "Group seat selection",
        level: "Intermediate",
        description: "Let a group of friends hold seats together and each pay for their own ticket within the hold window.",
        requirements: [
          "One hold covering several seats owned by a group booking",
          "Each member pays separately against the same booking",
          "Rules for what happens if one member does not pay before expiry",
        ],
        hints: ["Model a parent booking with child payments.", "Extending the hold for everyone when someone pays keeps the group together."],
      },
      {
        id: "dynamic-pricing",
        title: "Dynamic pricing",
        level: "Intermediate",
        description: "Prices should rise as a showtime fills up. The price the user sees must be the price they pay.",
        requirements: [
          "A pricing service that computes prices from occupancy",
          "The quoted price is locked when seats are held",
          "Price changes are auditable",
        ],
        hints: ["Store the quoted price on the pending booking.", "Recompute prices asynchronously from booking events, not on every page view."],
      },
      {
        id: "notifications",
        title: "Reminder notifications",
        level: "Beginner",
        description: "Send a push notification two hours before the movie starts and an email if the showtime is cancelled.",
        requirements: [
          "A scheduler that finds bookings due for a reminder",
          "A notification worker with push and email channels",
          "No duplicate reminders if the job runs twice",
        ],
        hints: ["Record `reminder_sent_at` on the booking and update it with a conditional write.", "Cancellations are events on the existing queue."],
      },
    ],
  },
];
