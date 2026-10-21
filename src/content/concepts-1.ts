import type { Topic } from "./types";

export const conceptTopics1: Topic[] = [
  {
    id: "scaling",
    category: "concepts",
    title: "Vertical vs Horizontal Scaling",
    summary:
      "When a bigger machine is enough, when you need more machines, and why state, not compute, is what makes scaling hard.",
    level: "Beginner",
    minutes: 18,
    lesson: [
      {
        heading: "1. What scaling actually means",
        paragraphs: [
          "Scaling is the ability to handle more load (requests per second, data volume, concurrent users) by adding resources, ideally without rewriting the system. Every design discussion eventually asks: **what breaks first when traffic grows 10×, and how do you fix it?**",
          "There are two levers. **Vertical scaling** (scale up) makes one machine bigger. **Horizontal scaling** (scale out) adds more machines and spreads the work across them.",
        ],
      },
      {
        heading: "2. Vertical scaling: underrated and simple",
        paragraphs: [
          "Moving from a 4-core / 16 GB instance to a 64-core / 512 GB instance requires zero code changes. Modern hardware is enormous: a single well-tuned PostgreSQL server can handle tens of thousands of simple queries per second and several terabytes of data.",
        ],
        bullets: [
          "**Pros:** no distributed-systems complexity, strong consistency for free, easy to operate.",
          "**Cons:** a hard ceiling (the biggest machine you can buy), cost grows faster than linearly at the top end, and the machine remains a **single point of failure**. Upgrades usually need downtime.",
        ],
        callout: {
          kind: "tip",
          text: "In interviews, saying \"a single large Postgres instance handles this load; I'd scale it vertically first\" is a sign of maturity, as long as you back it with numbers.",
        },
      },
      {
        heading: "3. Horizontal scaling: the stateless tier",
        paragraphs: [
          "To add machines behind a load balancer, any instance must be able to serve any request. That requires the application tier to be **stateless**: no user session in local memory, no uploaded files on local disk, no in-process data that other instances need.",
          "Move state out to shared systems: sessions to Redis, files to object storage, background jobs to a queue. Once the app tier is stateless, scaling it is almost free: add instances and the load balancer spreads traffic.",
        ],
        table: {
          headers: ["State", "Where it lived", "Where it moves"],
          rows: [
            ["User session", "Server memory (sticky sessions)", "Redis or signed JWT cookie"],
            ["Uploaded files", "Local disk", "Object storage (S3)"],
            ["Background work", "Threads inside the web server", "Message queue + workers"],
            ["Config / feature flags", "Local files", "Config service or env, reloaded"],
          ],
        },
      },
      {
        heading: "4. Scaling the data tier",
        paragraphs: [
          "The database is where scaling gets hard, because it holds state that must stay consistent. Apply the cheapest fix first:",
        ],
        bullets: [
          "**Optimize first:** indexes, query fixes and connection pooling often buy 10×.",
          "**Cache reads:** a cache with a 90% hit rate cuts DB read load by 10×.",
          "**Read replicas:** scale reads horizontally; writes still go to one primary.",
          "**Sharding:** split data across many primaries to scale writes and storage. Most complex, so do it last.",
        ],
      },
      {
        heading: "5. Autoscaling",
        paragraphs: [
          "In the cloud, the stateless tier can grow and shrink automatically. An autoscaler watches a metric (CPU above 60%, request latency, queue depth) and adjusts the instance count between a minimum and a maximum.",
        ],
        bullets: [
          "Scale on a metric that **leads** the problem (queue depth, RPS) rather than lags it.",
          "Keep a warm minimum: new instances take 30s–3min to boot and warm caches.",
          "Use **scheduled scaling** for predictable peaks (a 9am rush, a midnight flash sale).",
          "Protect downstream systems: 100 new app servers can open 100× more DB connections.",
        ],
        callout: {
          kind: "warning",
          text: "Autoscaling the app tier can take down the database. Put a connection pooler (PgBouncer) in front of the DB and cap connections per instance.",
        },
      },
      {
        heading: "6. Estimating capacity",
        paragraphs: ["A quick model of how many servers you need:"],
        code: {
          language: "text",
          content: `Peak RPS             = 10M DAU × 20 req/day ÷ 86,400 × 5 (peak factor) ≈ 11,600 RPS
Per-instance capacity = 500 RPS at 60% CPU (measured by load test)
Instances needed      = 11,600 ÷ 500 ≈ 24, plus N+2 for failures/deploys ≈ 26`,
        },
      },
    ],
    architecture: {
      caption:
        "A horizontally scaled web app: a stateless app tier behind a load balancer, shared session store, object storage for files, read replicas for reads, and a queue for background work.",
      nodes: [
        { id: "client", kind: "client", label: "Browser / App", x: 0, y: 280 },
        { id: "lb", kind: "lb", x: 260, y: 260 },
        { id: "monitor", kind: "monitoring", label: "Metrics + Autoscaler", x: 520, y: 0 },
        { id: "app1", kind: "service", label: "App Server 1", x: 520, y: 140 },
        { id: "app2", kind: "service", label: "App Server 2", x: 520, y: 280 },
        { id: "app3", kind: "service", label: "App Server N", x: 520, y: 420 },
        { id: "files", kind: "storage", label: "S3 (uploads)", x: 780, y: 0 },
        { id: "session", kind: "cache", label: "Redis (sessions)", x: 780, y: 140 },
        { id: "primary", kind: "sql", label: "Primary DB", x: 785, y: 275 },
        { id: "replica", kind: "sql", label: "Read Replica", x: 785, y: 420 },
        { id: "queue", kind: "queue", label: "Job Queue", x: 780, y: 560 },
        { id: "worker", kind: "worker", label: "Job Workers", x: 1040, y: 560 },
      ],
      edges: [
        ["client", "lb", "HTTPS"],
        ["lb", "app1"],
        ["lb", "app2"],
        ["lb", "app3"],
        ["app1", "monitor", "CPU / RPS"],
        ["app1", "files", "presigned PUT"],
        ["app1", "session", "session"],
        ["app2", "primary", "writes"],
        ["app3", "replica", "reads"],
        ["primary", "replica", "replicate"],
        ["app3", "queue", "enqueue job"],
        ["queue", "worker"],
      ],
    },
    walkthrough: [
      { title: "Request enters", detail: "The client's HTTPS request reaches the load balancer, which health-checks every app server and only routes to healthy ones." },
      { title: "Any instance can serve it", detail: "The LB picks an app server (round robin or least connections). Because servers are stateless, no sticky sessions are needed." },
      { title: "Session lookup", detail: "The app server reads the session from Redis using the session cookie, so a user can hit a different server on every request." },
      { title: "Reads vs writes", detail: "Writes go to the primary database. Reads that tolerate a little lag go to the read replica, which receives changes asynchronously from the primary." },
      { title: "Files bypass the app", detail: "For uploads, the app returns a presigned S3 URL; the client uploads directly, so file traffic never consumes app server capacity." },
      { title: "Slow work is async", detail: "Emails, image processing and reports are pushed to the job queue and processed by a separately scaled worker pool." },
      { title: "Autoscaling loop", detail: "The autoscaler watches CPU and RPS. Above target it adds app servers; when load drops it removes them, keeping a warm minimum." },
    ],
    cases: [
      { scenario: "An app server crashes", handling: "The load balancer's health check fails within seconds and traffic shifts to the remaining servers. Users lose nothing, because sessions live in Redis." },
      { scenario: "Sudden 5× traffic spike", handling: "The autoscaler adds instances, but they take minutes to boot. Keep 30–50% headroom at the minimum size and rate-limit at the edge to survive the gap." },
      { scenario: "The database becomes the bottleneck", handling: "Adding app servers makes it worse. Add caching and read replicas, tune slow queries, and only then consider sharding writes." },
      { scenario: "Too many DB connections after scaling out", handling: "Put a connection pooler between the app and the DB, and cap the pool size per instance so 50 instances × 20 connections stays within DB limits." },
      { scenario: "Redis session store fails", handling: "Run Redis with a replica and automatic failover. As a fallback, signed stateless tokens (JWT) let users stay logged in without the store." },
      { scenario: "A deploy rolls out a bad build", handling: "Use rolling or blue-green deploys with health checks; the LB stops sending traffic to failing instances and the deploy halts automatically." },
      { scenario: "Read-after-write on a replica", handling: "A user saves a profile and the next read hits a lagging replica. Route that user's reads to the primary for a few seconds after a write." },
    ],
    tradeoffs: [
      { option: "Vertical scaling", pros: "No code changes, simple ops, strong consistency", cons: "Hard ceiling, expensive at the top end, single point of failure" },
      { option: "Horizontal scaling (stateless tier)", pros: "Near-linear capacity, fault tolerant, cheap commodity machines", cons: "State must be externalized; more moving parts to operate" },
      { option: "Read replicas", pros: "Easy read scaling, also gives failover candidates", cons: "Replication lag; does not scale writes" },
      { option: "Sharding", pros: "Scales writes and storage without limit", cons: "Cross-shard queries and transactions are hard; rebalancing is painful" },
    ],
    interviewQuestions: [
      { question: "Why must the app tier be stateless to scale horizontally?", answer: "If a server holds user state in memory, requests from that user must always return to it (sticky sessions). That breaks load balancing and loses state when the server dies. Externalizing state lets any instance serve any request." },
      { question: "When would you choose vertical over horizontal scaling?", answer: "When load fits comfortably on one machine with headroom, especially for the database. It avoids distributed complexity. Switch to horizontal when you approach the hardware ceiling or need fault tolerance across machines." },
      { question: "Your service scaled from 10 to 100 instances and latency got worse. Why?", answer: "A shared dependency saturated, usually the database (connection exhaustion or lock contention) or a cache hot key. Scaling the stateless tier only moves the bottleneck downstream." },
      { question: "How do you decide what metric to autoscale on?", answer: "Pick one that correlates with user pain and leads it: RPS per instance or queue depth for workers. CPU is fine for CPU-bound services but misleading for I/O-bound ones." },
      { question: "How many servers do you need for 12,000 peak RPS?", answer: "Load-test one instance to find its capacity at a safe utilization (say 500 RPS at 60% CPU), divide (24), then add headroom for failures and deploys (N+2, so about 26)." },
    ],
    keyTakeaways: [
      "Scale vertically first when it fits; it is the simplest option with no distributed complexity.",
      "Make the app tier stateless: sessions in Redis, files in S3, slow work in queues.",
      "The database is the hardest part to scale: optimize, cache, replicate, and shard last.",
      "Autoscale on leading metrics and protect downstream systems from the extra connections.",
      "Always quantify: peak RPS divided by per-instance capacity, plus headroom.",
    ],
    challenges: [
      {
        id: "multi-az",
        title: "Survive an availability-zone outage",
        level: "Intermediate",
        description: "Extend the foundation so the app keeps serving traffic if an entire data center (AZ) goes dark.",
        requirements: [
          "Spread app servers across at least 2 AZs behind the load balancer",
          "Primary DB in one AZ with a synchronous standby in another and automatic failover",
          "Redis with a replica in a second AZ",
          "Capacity math: each AZ alone must handle peak traffic (or say how much degradation is acceptable)",
        ],
        hints: ["N+1 at the AZ level: 3 AZs at 50% capacity each survive the loss of one.", "Managed databases (RDS Multi-AZ) do sync standby + failover for you."],
      },
      {
        id: "background-autoscale",
        title: "Autoscale the worker pool on queue depth",
        level: "Beginner",
        description: "Video thumbnails are piling up during peak hours. Make the worker tier scale independently based on backlog.",
        requirements: [
          "Publish queue depth / oldest-message age as a metric",
          "Autoscaler rule for workers separate from the web tier",
          "Retry with backoff and a dead-letter queue for poison messages",
        ],
        hints: ["Target: messages per worker × processing time < acceptable delay.", "Scale to zero overnight if the workload allows it."],
      },
      {
        id: "global-users",
        title: "Serve users on three continents",
        level: "Advanced",
        description: "Users in Europe and Asia complain about 300ms latency. Extend the system to multiple regions.",
        requirements: [
          "GeoDNS or anycast routing to the nearest region",
          "A CDN for static assets and cacheable API responses",
          "A decision on where writes go (single home region vs multi-region writes)",
          "How sessions and caches work across regions",
        ],
        hints: ["Start with read-local, write-home: replicas in every region, one primary region.", "Pin each user to a home region to keep writes local."],
      },
    ],
  },
  {
    id: "cap-theorem",
    category: "concepts",
    title: "CAP Theorem and Consistency Models",
    summary:
      "When the network splits, you choose between answering with possibly stale data or refusing to answer. PACELC, consistency levels and quorums turn that choice into engineering decisions.",
    level: "Intermediate",
    minutes: 22,
    lesson: [
      {
        heading: "1. The CAP theorem, stated practically",
        paragraphs: [
          "CAP says a distributed data store can provide at most two of **Consistency** (every read sees the latest write), **Availability** (every request to a non-failed node gets a response) and **Partition tolerance** (the system keeps working when messages between nodes are lost).",
          "Networks do partition (cables get cut, switches fail, GC pauses look like outages), so **P is not optional**. The real choice is what happens *during* a partition: refuse some requests to stay consistent (**CP**), or answer everything and risk stale or conflicting data (**AP**).",
        ],
        callout: {
          kind: "tip",
          text: "Don't say \"I'll pick CA.\" A system spread over a network cannot opt out of partitions. Say which behaviour you want during one, per feature.",
        },
      },
      {
        heading: "2. PACELC: the everyday trade-off",
        paragraphs: [
          "Partitions are rare; latency is constant. PACELC extends CAP: **if Partition, choose A or C; Else, choose Latency or Consistency.** Even with a healthy network, waiting for replicas to confirm a write (consistency) costs milliseconds, sometimes a cross-region round trip of 100ms+.",
        ],
        table: {
          headers: ["System", "During partition (PA/PC)", "Normal operation (EL/EC)"],
          rows: [
            ["DynamoDB / Cassandra (default)", "PA: stay available", "EL: favor low latency"],
            ["MongoDB (majority writes)", "PC: minority side stops accepting writes", "EC: wait for majority"],
            ["Spanner / CockroachDB", "PC", "EC: pay latency for strict consistency"],
            ["PostgreSQL + async replicas", "PC for writes (single primary)", "EL for replica reads"],
          ],
        },
      },
      {
        heading: "3. Consistency models from strongest to weakest",
        bullets: [
          "**Linearizable (strong):** the system behaves as if there is one copy of the data; once a write completes, every read sees it. Needed for balances, inventory and locks.",
          "**Sequential:** all nodes see operations in the same order, not necessarily in real time.",
          "**Causal:** operations that are causally related (a reply after a comment) are seen in order by everyone; unrelated ones may appear in different orders.",
          "**Read-your-writes:** a user always sees their own updates, even if others see them later.",
          "**Monotonic reads:** a user never sees data go backwards in time (avoid bouncing between a fresh and a stale replica).",
          "**Eventual:** if writes stop, all replicas converge. No guarantee about how long that takes, typically milliseconds to seconds.",
        ],
      },
      {
        heading: "4. Quorums: tuning consistency with numbers",
        paragraphs: [
          "Leaderless stores (Cassandra, DynamoDB) replicate each key to **N** nodes. A write waits for **W** acknowledgements; a read queries **R** nodes and takes the newest value. If **R + W > N**, every read set overlaps every write set, so reads see the latest acknowledged write.",
        ],
        table: {
          headers: ["N / W / R", "Guarantee", "Behaviour"],
          rows: [
            ["3 / 2 / 2 (QUORUM)", "R + W > N: reads see latest write", "Survives 1 node down for both reads and writes"],
            ["3 / 1 / 1 (ONE)", "Eventual", "Fastest; a read may return stale data"],
            ["3 / 3 / 1", "Strong reads, fragile writes", "Any single node down blocks writes"],
          ],
        },
        callout: {
          kind: "warning",
          text: "Quorums alone are not full linearizability: concurrent writes, sloppy quorums and clock-based last-write-wins can still surprise you. Use conditional writes or consensus (Raft/Paxos) for true compare-and-set.",
        },
      },
      {
        heading: "5. Choosing per feature, not per system",
        paragraphs: [
          "Real systems mix models. A wallet app keeps the **ledger** strongly consistent (a double spend costs real money) while the **activity feed**, profile pictures and like counts are eventually consistent (a few seconds of staleness is invisible).",
        ],
        table: {
          headers: ["Feature", "Choice", "Why"],
          rows: [
            ["Account balance, transfers", "CP / linearizable", "Overdrafts and double spends are unacceptable"],
            ["Seat or inventory reservation", "CP", "Overselling must be impossible"],
            ["Social feed, likes, view counts", "AP / eventual", "Staleness is harmless; availability matters more"],
            ["User profile edit", "Read-your-writes", "The editor must see the change; others can lag"],
            ["Shopping cart", "AP with merge", "Never lose an add-to-cart; merge conflicts later"],
          ],
        },
      },
      {
        heading: "6. Handling conflicts in AP systems",
        bullets: [
          "**Last-write-wins (LWW):** keep the value with the highest timestamp. Simple, but silently drops concurrent updates, and clock skew makes \"latest\" unreliable.",
          "**Version vectors:** detect concurrent writes and keep both siblings for the application to merge.",
          "**CRDTs:** data types (counters, sets, maps) designed so concurrent updates always merge deterministically.",
          "**Application merge:** e.g. union of shopping-cart items.",
        ],
      },
    ],
    architecture: {
      caption:
        "A wallet app that mixes models: transfers go to a strongly consistent ledger with a synchronous replica, while profiles and activity use an AP store replicated across data centers.",
      nodes: [
        { id: "client", kind: "mobile", label: "Wallet App", x: 0, y: 280 },
        { id: "gateway", kind: "gateway", x: 260, y: 280 },
        { id: "queue", kind: "queue", label: "Balance Events", x: 520, y: 0 },
        { id: "notify", kind: "worker", label: "Notification Worker", x: 780, y: 0 },
        { id: "wallet", kind: "service", label: "Transfer Service (CP)", x: 520, y: 140 },
        { id: "ledger", kind: "sql", label: "Ledger Leader", x: 785, y: 135 },
        { id: "standby", kind: "sql", label: "Sync Standby", x: 1045, y: 135 },
        { id: "profile", kind: "service", label: "Profile Service (AP)", x: 520, y: 420 },
        { id: "cass", kind: "nosql", label: "Cassandra DC1 (RF=3)", x: 785, y: 415 },
        { id: "cass2", kind: "nosql", label: "Cassandra DC2", x: 1045, y: 415 },
        { id: "cache", kind: "cache", label: "Profile Cache", x: 780, y: 560 },
      ],
      edges: [
        ["client", "gateway"],
        ["gateway", "wallet", "POST /transfers"],
        ["gateway", "profile", "GET /profile"],
        ["wallet", "ledger", "ACID txn"],
        ["ledger", "standby", "sync commit"],
        ["wallet", "queue", "after commit"],
        ["queue", "notify"],
        ["profile", "cass", "QUORUM / ONE"],
        ["cass", "cass2", "async repl"],
        ["profile", "cache"],
      ],
    },
    walkthrough: [
      { title: "Transfer request", detail: "The app sends `POST /transfers` with an idempotency key. The gateway routes it to the Transfer Service, which is designed to be CP." },
      { title: "Strongly consistent write", detail: "The service debits and credits both accounts in one ACID transaction on the ledger leader, with a check that the balance cannot go negative." },
      { title: "Synchronous replication", detail: "The leader only reports success once the standby has the commit on disk. If the leader dies, no acknowledged transfer is lost." },
      { title: "Partition behaviour (CP)", detail: "If the leader can't reach the standby or loses its lease, it stops accepting transfers and returns 503. Refusing is safer than double spending." },
      { title: "Side effects after commit", detail: "A balance event is published only after the commit succeeds; the notification worker sends the push message asynchronously." },
      { title: "Profile reads (AP)", detail: "Profile and activity reads go to Cassandra with consistency ONE (fast) or QUORUM (fresher) and are cached. During a partition both DCs keep answering." },
      { title: "Convergence", detail: "Cassandra replicates asynchronously between DCs; hinted handoff and read repair bring replicas back in sync after a partition heals." },
    ],
    cases: [
      { scenario: "Network partition between ledger leader and standby", handling: "The leader stops acknowledging writes (it can't satisfy the sync-commit rule). Transfers fail fast with a retryable error; reads of the confirmed balance still work." },
      { scenario: "Ledger leader crashes", handling: "A consensus-based failover manager promotes the standby, which has every acknowledged transaction. Clients retry with the same idempotency key, so nothing is applied twice." },
      { scenario: "Split brain: two nodes both think they are leader", handling: "Prevented by leases from a consensus store (etcd/ZooKeeper) and fencing tokens: the old leader's writes carry a stale epoch and are rejected." },
      { scenario: "User edits their profile and immediately reloads", handling: "Provide read-your-writes: write and read at QUORUM, or route that user's reads to the same DC and bypass the cache for a few seconds." },
      { scenario: "Concurrent profile edits from two devices", handling: "Use per-field last-write-wins with server timestamps, or version checks that reject a stale update and ask the client to refresh." },
      { scenario: "DC2 is cut off for 10 minutes", handling: "Both DCs keep serving profile reads and writes (AP). After the partition heals, hinted handoff replays missed writes and anti-entropy repair fixes the rest." },
      { scenario: "Notification sent but transfer rolled back", handling: "Avoided by publishing only after commit, ideally with the transactional outbox pattern so event and transaction are atomic." },
    ],
    tradeoffs: [
      { option: "CP (consistency first)", pros: "No stale or conflicting data; simple reasoning for money and inventory", cons: "Unavailable during partitions; higher write latency" },
      { option: "AP (availability first)", pros: "Always answers, low latency, survives DC outages", cons: "Stale reads and conflicts that need merge logic" },
      { option: "Quorum reads/writes (R+W>N)", pros: "Tunable per query; tolerates node failures", cons: "Higher latency than ONE; not full linearizability under concurrency" },
      { option: "Synchronous replication", pros: "Zero data loss on failover", cons: "Each write waits for the slowest replica; a stuck replica blocks writes" },
    ],
    interviewQuestions: [
      { question: "Why can't you choose CA?", answer: "Partitions are a fact of networks, not a design option. A system that claims CA is either single-node or will behave as CP or AP when a partition actually happens." },
      { question: "What does PACELC add to CAP?", answer: "It covers normal operation: even without a partition there's a trade-off between latency and consistency, because waiting for replicas takes time. Most day-to-day design choices are about the EL/EC half." },
      { question: "With N=3, what W and R give strong reads, and what's the cost?", answer: "Any R + W > 3, e.g. W=2, R=2. Each operation waits for two replicas, so it's slower than ONE, but it tolerates one node failure for both reads and writes." },
      { question: "Which parts of an e-commerce site need strong consistency?", answer: "Payments, inventory decrement and order creation. Product catalog, reviews, recommendations and view counts can be eventually consistent and heavily cached." },
      { question: "How do you give users read-your-writes on top of async replicas?", answer: "Track the user's last write (timestamp or LSN) and route their reads to the primary or to a replica that has caught up past that point, for a short window after writing." },
    ],
    keyTakeaways: [
      "Partition tolerance is mandatory; the real choice is C or A during a partition.",
      "PACELC: even without partitions you trade latency for consistency.",
      "Decide per feature: money and inventory CP, feeds and counters AP.",
      "Quorums (R + W > N) let you tune consistency per query.",
      "AP systems need a conflict strategy: LWW, version vectors, CRDTs or app-level merge.",
    ],
    challenges: [
      {
        id: "multi-region-ledger",
        title: "Multi-region ledger",
        level: "Advanced",
        description: "Regulators require the wallet to survive the loss of an entire region with zero lost transfers. Extend the CP side across regions.",
        requirements: [
          "Ledger replicated across 3 regions using consensus (Raft / Spanner-style)",
          "Explain the latency cost of a cross-region commit and how you minimize it",
          "Show what happens to transfers in a region isolated from the majority",
        ],
        hints: ["A majority (2 of 3 regions) must ack each commit.", "Place the leader near most users; follower regions can serve stale-but-consistent snapshot reads."],
      },
      {
        id: "shopping-cart-crdt",
        title: "Conflict-free shopping cart",
        level: "Intermediate",
        description: "Add a shopping cart that must never lose an item, even when the user edits it on two devices during a partition.",
        requirements: [
          "Store carts in the AP store with a merge strategy (OR-Set CRDT or union)",
          "Explain how a removed item doesn't reappear after merge",
          "Checkout must move from AP to CP (inventory + payment)",
        ],
        hints: ["Observed-remove sets track add/remove tags to handle deletes.", "Validate the merged cart against live inventory at checkout."],
      },
      {
        id: "balance-read-scaling",
        title: "Scale balance reads without breaking consistency",
        level: "Intermediate",
        description: "Balance reads are 50× more frequent than transfers and are overloading the ledger leader.",
        requirements: [
          "Serve most balance reads from replicas or a cache",
          "Guarantee users see their own transfers immediately (read-your-writes)",
          "Show how stale balance displays are prevented from authorizing a payment",
        ],
        hints: ["Cache balances with the ledger version; invalidate on commit events.", "Authorization always reads from the leader; display can be slightly stale."],
      },
    ],
  },
  {
    id: "caching",
    category: "concepts",
    title: "Caching",
    summary:
      "Raising the hit rate from 80% to 95% makes reads about 3× faster and cuts database load 4×. The hard parts are invalidation, hot keys and stampedes.",
    level: "Beginner",
    minutes: 24,
    lesson: [
      {
        heading: "1. Why caching works",
        paragraphs: [
          "Access patterns are skewed: a small fraction of keys (popular products, celebrity profiles, today's news) receives most requests. Storing those results in fast memory, close to where they're needed, avoids repeating expensive work: database queries, API calls, rendering.",
          "A cache helps twice: it **reduces latency** for the user and it **reduces load** on the system behind it. Always mention both.",
        ],
      },
      {
        heading: "2. The hit-rate math",
        paragraphs: [
          "Assume a cache lookup costs 1ms, a database query 50ms, and 1,000 RPS. A miss pays for both: `avg = h × 1 + (1 − h) × (1 + 50)`. Database load is `(1 − h) × RPS`.",
        ],
        table: {
          headers: ["Hit rate", "Average latency", "DB load", "vs. 80%"],
          rows: [
            ["0% (no cache)", "50 ms", "1,000 RPS", "—"],
            ["80%", "11.0 ms", "200 RPS", "baseline"],
            ["95%", "3.5 ms", "50 RPS", "3.1× faster, 4× less DB load"],
            ["99%", "1.5 ms", "10 RPS", "7× faster, 20× less DB load"],
          ],
        },
        callout: {
          kind: "tip",
          text: "The last few percent matter most: going from 95% to 99% cuts DB load another 5×. That's why teams fight for hit rate with bigger caches and smarter keys.",
        },
      },
      {
        heading: "3. Where to cache",
        table: {
          headers: ["Layer", "Example", "Good for"],
          rows: [
            ["Browser", "Cache-Control headers", "Static assets, per-user pages"],
            ["CDN / edge", "CloudFront, Cloudflare", "Images, JS/CSS, public API responses"],
            ["In-process", "LRU map inside the service", "Ultra-hot keys, config; no network hop"],
            ["Distributed cache", "Redis, Memcached", "Shared results across all instances"],
            ["Database", "Buffer pool, materialized views", "Repeated queries and aggregates"],
          ],
        },
      },
      {
        heading: "4. Read and write strategies",
        bullets: [
          "**Cache-aside (lazy loading):** the app reads the cache; on a miss it reads the DB and populates the cache. The most common pattern; only requested data is cached, and the cache can fail without breaking correctness.",
          "**Read-through:** the cache library itself loads from the DB on a miss. Same behaviour, cleaner app code.",
          "**Write-through:** writes update the cache and the DB synchronously. The cache is always fresh, but writes are slower and you cache data that may never be read.",
          "**Write-behind (write-back):** writes go to the cache and are flushed to the DB asynchronously in batches. Very fast writes, but data is lost if the cache dies before flushing.",
          "**Refresh-ahead:** the cache refreshes popular keys shortly before they expire, so hot keys never miss.",
        ],
        code: {
          language: "python",
          content: `def get_product(pid):
    data = redis.get(f"product:{pid}")
    if data:
        return data                      # hit
    data = db.query("SELECT ... WHERE id = %s", pid)
    redis.set(f"product:{pid}", data, ex=300 + random.randint(0, 60))  # TTL + jitter
    return data`,
        },
      },
      {
        heading: "5. Eviction policies",
        paragraphs: ["Memory is finite; when the cache is full, something must go."],
        bullets: [
          "**LRU (least recently used):** evict what hasn't been touched longest. A good default; Redis uses an approximated LRU.",
          "**LFU (least frequently used):** evict what is accessed least often. Better when a few keys are consistently popular and one-off scans shouldn't flush them.",
          "**TTL-based:** every entry expires after a fixed time, which also bounds staleness.",
          "**FIFO / random:** simple, rarely the best choice.",
        ],
      },
      {
        heading: "6. Invalidation: the hard part",
        paragraphs: [
          "\"There are only two hard things in computer science: cache invalidation and naming things.\" When the source data changes, stale cache entries must be updated or removed.",
        ],
        bullets: [
          "**TTL:** accept up to N seconds of staleness. Simple and robust; pick N per data type.",
          "**Delete on write:** after updating the DB, delete the cache key so the next read reloads it. Delete rather than overwrite, to avoid races where an older value wins.",
          "**Event-driven (CDC):** stream DB changes (Debezium → Kafka) to an invalidator that deletes keys and purges the CDN. Catches every writer, including batch jobs and admin tools.",
          "**Versioned keys:** include a version in the key (`product:42:v7`); bumping the version makes old entries unreachable.",
        ],
        callout: {
          kind: "warning",
          text: "Race: reader A misses and loads the old value, writer B updates the DB and deletes the key, then A writes the stale value back into the cache. Mitigate with short TTLs, delayed double-delete, or version checks on set.",
        },
      },
      {
        heading: "7. Hot keys, thundering herds and stampedes",
        bullets: [
          "**Hot key:** one key (a flash-sale product) gets 100k RPS and saturates a single Redis shard. Fix: a small in-process cache in each service instance, or replicate the key under several names (`key#1..#8`) and read a random copy.",
          "**Thundering herd / cache stampede:** a popular key expires and thousands of concurrent requests all miss and hit the DB at once. Fix: **request coalescing** (single-flight), where one request recomputes while the others wait; or a **lock** (`SET lock NX PX 5000`) around recomputation.",
          "**Synchronized expiry:** many keys loaded together expire together. Fix: add **TTL jitter** (e.g. 300s ± 60s).",
          "**Stale-while-revalidate:** serve the slightly expired value while one background request refreshes it.",
          "**Cache penetration:** requests for keys that don't exist always miss. Fix: cache negative results briefly, or use a Bloom filter.",
        ],
      },
    ],
    architecture: {
      caption:
        "A read-heavy product catalog: CDN for images and pages, cache-aside Redis in front of the database, and CDC-driven invalidation that deletes stale keys and purges the CDN on every change.",
      nodes: [
        { id: "client", kind: "client", label: "Shopper", x: 0, y: 280 },
        { id: "s3", kind: "storage", label: "S3 (product images)", x: 520, y: 0 },
        { id: "cdn", kind: "cdn", x: 260, y: 140 },
        { id: "monitor", kind: "monitoring", label: "Hit-rate Metrics", x: 780, y: 140 },
        { id: "lb", kind: "lb", x: 260, y: 380 },
        { id: "svc", kind: "service", label: "Catalog Service", x: 520, y: 420 },
        { id: "redis", kind: "cache", label: "Redis (cache-aside)", x: 780, y: 280 },
        { id: "purge", kind: "external", label: "CDN Purge API", x: 1040, y: 280 },
        { id: "db", kind: "sql", label: "Product DB", x: 785, y: 555 },
        { id: "admin", kind: "service", label: "Admin / Pricing", x: 520, y: 560 },
        { id: "cdc", kind: "queue", label: "CDC Stream (Kafka)", x: 1040, y: 560 },
        { id: "inval", kind: "worker", label: "Invalidator", x: 1040, y: 420 },
      ],
      edges: [
        ["client", "cdn", "images, pages"],
        ["cdn", "s3", "origin"],
        ["client", "lb", "API"],
        ["lb", "svc"],
        ["svc", "redis", "1. GET"],
        ["svc", "db", "2. miss"],
        ["svc", "monitor", "hit/miss"],
        ["admin", "db", "UPDATE price"],
        ["db", "cdc", "Debezium"],
        ["cdc", "inval"],
        ["inval", "redis", "DEL key"],
        ["inval", "purge", "purge URL"],
      ],
    },
    walkthrough: [
      { title: "Static content from the edge", detail: "Product images, JS and CSS are fetched from the CDN, which fetches from S3 only on a miss. Most of these requests never reach our servers." },
      { title: "API request", detail: "`GET /products/42` goes through the load balancer to any Catalog Service instance." },
      { title: "Cache lookup", detail: "The service checks Redis for `product:42`. On a hit (95%+ of the time) it returns in about 1ms." },
      { title: "Miss path", detail: "On a miss, one request (single-flight) queries the product DB and writes the result to Redis with a TTL plus jitter; concurrent requests for the same key wait for that result." },
      { title: "A price change", detail: "The pricing tool updates the DB. Nothing in the write path touches the cache directly." },
      { title: "CDC invalidation", detail: "Debezium streams the row change to Kafka. The invalidator deletes `product:42` from Redis and purges the product page URL from the CDN." },
      { title: "Observe", detail: "Hit/miss counters feed dashboards and alerts; a sudden hit-rate drop usually means a deploy changed key formats or a cache node failed." },
    ],
    cases: [
      { scenario: "A flash-sale product becomes a hot key", handling: "Add a 1–5 second in-process cache in each service instance so the Redis shard sees one request per instance per second instead of 100k RPS." },
      { scenario: "A popular key expires under load (stampede)", handling: "Single-flight coalescing or a short Redis lock ensures one recomputation; others wait or get the stale value (stale-while-revalidate)." },
      { scenario: "Redis node fails", handling: "Run Redis with replicas and failover. During the gap the DB takes the full load, so size it for a cold-cache period or shed non-critical traffic." },
      { scenario: "Stale price shown after an update", handling: "CDC invalidation removes the key within ~1 second; the TTL is a safety net that bounds staleness if an invalidation event is lost." },
      { scenario: "Requests for nonexistent product IDs", handling: "Cache a 'not found' marker for 30–60 seconds, or check a Bloom filter of valid IDs, so bots can't bypass the cache." },
      { scenario: "Cache cold after deploy or restart", handling: "Warm the cache from a list of top keys before taking traffic, and roll out new instances gradually." },
      { scenario: "Race writes a stale value back", handling: "Use short TTLs, a delayed second delete (~500ms after the write), or store a version and refuse to overwrite a newer one." },
    ],
    tradeoffs: [
      { option: "Cache-aside", pros: "Simple, caches only what's read, cache failure is non-fatal", cons: "First request after a miss is slow; invalidation races are possible" },
      { option: "Write-through", pros: "Cache always fresh; reads never stale", cons: "Slower writes; caches data that may never be read" },
      { option: "Write-behind", pros: "Very fast writes; batches DB load", cons: "Risk of data loss; more complex recovery" },
      { option: "TTL-only invalidation", pros: "Trivial to implement; self-healing", cons: "Data can be stale for up to the full TTL" },
      { option: "CDC-driven invalidation", pros: "Near-instant freshness; catches every writer", cons: "Extra infrastructure (Kafka, Debezium, worker)" },
    ],
    interviewQuestions: [
      { question: "Quantify the benefit of moving from 80% to 95% hit rate.", answer: "With 1ms cache and 50ms DB, average latency drops from 11ms to 3.5ms (about 3×), and DB load drops from 20% of traffic to 5% (4× less)." },
      { question: "Why delete the cache key on write instead of updating it?", answer: "Concurrent writers can apply cache updates out of order, leaving an old value. Deleting forces the next read to load the current DB value, which is simpler and safer." },
      { question: "How do you handle a cache stampede?", answer: "Coalesce requests so only one recomputes (single-flight or a distributed lock), serve stale-while-revalidate, refresh hot keys ahead of expiry, and add TTL jitter." },
      { question: "What's a hot key and how do you fix it?", answer: "A single key whose traffic exceeds what one cache node can handle. Add a local in-process cache, or shard the key into several copies and read one at random." },
      { question: "When should you NOT cache?", answer: "When data must be strictly fresh (account balances for authorization), when the hit rate would be low (unique queries), or when the cost of serving stale data exceeds the latency saved." },
    ],
    keyTakeaways: [
      "A cache cuts both latency and backend load; quantify both with the hit-rate formula.",
      "Cache-aside with TTL is the default; add CDC invalidation when freshness matters.",
      "Always state how you invalidate and what staleness is acceptable.",
      "Know the three failure modes: hot keys, stampedes, and penetration.",
      "Layer caches: browser, CDN, in-process and Redis each remove load from the next.",
    ],
    challenges: [
      {
        id: "personalized-prices",
        title: "Personalized prices and promotions",
        level: "Intermediate",
        description: "Prices now depend on the user's segment (member, new user, region). Extend the cache so it stays effective without serving one user's price to another.",
        requirements: [
          "Split cacheable shared data (product details) from per-segment data (price)",
          "Design cache keys that include the segment, not the user ID",
          "Make sure the CDN never caches personalized responses",
        ],
        hints: ["Use keys like `price:42:segment:gold`; a few segments keep the hit rate high.", "Set `Cache-Control: private` on personalized API responses."],
      },
      {
        id: "flash-sale-stock",
        title: "Live stock counts during a flash sale",
        level: "Advanced",
        description: "The product page must show remaining stock that updates every second while 200k users watch the same item.",
        requirements: [
          "Keep stock in Redis with atomic decrements as the source for display",
          "Prevent the single stock key from becoming a hot-key bottleneck",
          "Push or poll updates efficiently to many viewers",
        ],
        hints: ["Approximate display counts can be cached for 1s locally; the actual decrement stays atomic in Redis.", "Consider SSE fan-out from a small number of servers instead of every client polling."],
      },
      {
        id: "multi-region-cache",
        title: "Multi-region cache coherence",
        level: "Advanced",
        description: "The catalog is served from three regions, each with its own Redis. A price change must be visible everywhere within 2 seconds.",
        requirements: [
          "A per-region Redis cluster and CDN configuration",
          "Fan-out of invalidation events to all regions",
          "A fallback if a region misses an invalidation",
        ],
        hints: ["Replicate the CDC topic to every region (MirrorMaker) with a local invalidator.", "Short TTLs bound the worst case."],
      },
      {
        id: "search-results-cache",
        title: "Cache search and category pages",
        level: "Beginner",
        description: "Category listing pages (`/c/shoes?page=2&sort=price`) are expensive queries. Add caching for them.",
        requirements: [
          "Normalize query parameters into a canonical cache key",
          "Choose a TTL and explain the staleness trade-off",
          "Invalidate or tolerate changes when a product in the category changes",
        ],
        hints: ["Sort parameters and drop tracking params before hashing the key.", "Listing pages tolerate 30–60s staleness; detail pages need event invalidation."],
      },
    ],
  },
  {
    id: "sharding",
    category: "concepts",
    title: "Sharding and Partitioning",
    summary:
      "Split data across many database nodes when one machine can no longer handle the writes or the storage. Choosing the shard key is the decision that matters most.",
    level: "Intermediate",
    minutes: 24,
    lesson: [
      {
        heading: "1. When you actually need sharding",
        paragraphs: [
          "Sharding (horizontal partitioning) splits one logical dataset across multiple independent databases, each holding a subset of the rows. It is the only way to scale **writes** and **storage** beyond one machine, and it adds a lot of complexity.",
          "Before sharding, exhaust the simpler options: indexing and query tuning, vertical scaling, caching, and read replicas (which scale reads but not writes). Shard when write throughput, data size, or index size outgrows the largest practical machine.",
        ],
        callout: {
          kind: "tip",
          text: "Give the trigger in numbers: e.g. 50k writes/sec or 20 TB of data with a 2 TB working set. Saying \"we'll shard from day one\" without numbers is a red flag.",
        },
      },
      {
        heading: "2. Partitioning strategies",
        table: {
          headers: ["Strategy", "How it works", "Strengths", "Weaknesses"],
          rows: [
            ["Hash", "shard = hash(key) mod N (or a hash ring)", "Even distribution", "Range scans hit every shard; resharding moves data"],
            ["Range", "Key ranges per shard (A–F, G–M…)", "Efficient range queries", "Hot spots on sequential keys (timestamps)"],
            ["Directory / lookup", "A table maps key → shard", "Flexible; move single tenants", "The directory is a dependency that must be fast and available"],
            ["Geographic", "Shard by region or country", "Data locality, residency rules", "Uneven sizes; cross-region users"],
          ],
        },
      },
      {
        heading: "3. Choosing the shard key",
        paragraphs: ["A good shard key has three properties:"],
        bullets: [
          "**High cardinality:** many distinct values, so data can spread across many shards (not `country` or `status`).",
          "**Even load:** no single value gets a big share of the traffic (beware celebrity users or a giant tenant).",
          "**Query locality:** the most frequent queries include the key, so they hit exactly **one** shard.",
        ],
        table: {
          headers: ["System", "Good shard key", "Why"],
          rows: [
            ["Chat messages", "conversation_id", "A conversation's history is read together"],
            ["E-commerce orders", "user_id (customer)", "\"My orders\" is the hot query"],
            ["Multi-tenant SaaS", "tenant_id", "Tenants never query each other's data"],
            ["IoT time-series", "(device_id, day)", "Avoids one hot 'now' shard; bounded partitions"],
          ],
        },
      },
      {
        heading: "4. Routing queries to shards",
        bullets: [
          "**Application-level:** the service computes the shard and uses the right connection pool.",
          "**Proxy / router:** a layer like Vitess, Citus or a custom router hides shards from the app.",
          "**Shard map:** a small, highly available config (etcd or a metadata table) maps key ranges or virtual buckets to physical shards. Routers cache it and refresh when it changes.",
        ],
        code: {
          language: "text",
          content: `bucket   = hash(user_id) % 1024          # fixed number of virtual buckets
shard    = shard_map[bucket]             # e.g. bucket 517 → shard-3
rebalance = move buckets between shards, update shard_map`,
        },
        callout: {
          kind: "tip",
          text: "Use many more virtual buckets (e.g. 1,024) than physical shards. Rebalancing then moves whole buckets instead of rehashing every key.",
        },
      },
      {
        heading: "5. The cost: cross-shard operations",
        bullets: [
          "**Scatter-gather queries:** a query without the shard key must ask every shard and merge results. Latency is set by the slowest shard.",
          "**Cross-shard transactions:** need two-phase commit or sagas. Avoid by keeping related data on the same shard.",
          "**Secondary indexes:** looking up orders by `order_id` when sharded by `user_id` needs a global index (a separate lookup table or a search index fed by CDC).",
          "**Joins:** across shards they move to the application or an analytics warehouse.",
          "**Unique constraints:** only enforceable within a shard; global uniqueness needs a separate service.",
        ],
      },
      {
        heading: "6. Resharding and rebalancing",
        paragraphs: [
          "Data grows unevenly, so shards eventually need splitting or moving. Online resharding usually follows this sequence: **copy** the bucket's data to the new shard, **replicate** ongoing changes (CDC), **switch** the shard map so writes go to the new location, then **clean up** the old copy.",
          "Plan capacity so shards run at no more than ~50–60% to leave room for this work.",
        ],
      },
    ],
    architecture: {
      caption:
        "An order system sharded by user_id: a router maps users to virtual buckets and buckets to shards; a CDC-fed search index serves queries that don't include the shard key; a rebalancer moves buckets between shards.",
      nodes: [
        { id: "client", kind: "client", label: "Shop Client", x: 0, y: 280 },
        { id: "lb", kind: "lb", x: 260, y: 260 },
        { id: "map", kind: "nosql", label: "Shard Map (etcd)", x: 525, y: 0 },
        { id: "rebalancer", kind: "scheduler", label: "Rebalancer", x: 780, y: 140 },
        { id: "svc", kind: "service", label: "Order Service", x: 520, y: 280 },
        { id: "router", kind: "gateway", label: "Shard Router", x: 780, y: 280 },
        { id: "s0", kind: "sql", label: "Shard 0 (b0-255)", x: 1045, y: 60 },
        { id: "s1", kind: "sql", label: "Shard 1 (b256-511)", x: 1045, y: 200 },
        { id: "s2", kind: "sql", label: "Shard 2 (b512-767)", x: 1045, y: 340 },
        { id: "s3", kind: "sql", label: "Shard 3 (b768-1023)", x: 1045, y: 480 },
        { id: "cdc", kind: "queue", label: "CDC Stream", x: 780, y: 560 },
        { id: "search", kind: "search", label: "Global Order Index", x: 520, y: 480 },
      ],
      edges: [
        ["client", "lb"],
        ["lb", "svc"],
        ["svc", "router", "user_id"],
        ["router", "map", "cache shard map"],
        ["router", "s0"],
        ["router", "s1"],
        ["router", "s2"],
        ["router", "s3"],
        ["rebalancer", "map", "move bucket"],
        ["rebalancer", "s0", "copy data"],
        ["s3", "cdc", "binlog"],
        ["cdc", "search", "index"],
        ["svc", "search", "by order_id"],
      ],
    },
    walkthrough: [
      { title: "Request with the shard key", detail: "`GET /users/123/orders` reaches the Order Service, which passes `user_id=123` to the shard router." },
      { title: "Compute the bucket", detail: "The router computes `hash(123) % 1024 = 517` and looks up bucket 517 in its cached copy of the shard map: Shard 2." },
      { title: "Single-shard query", detail: "The query runs only on Shard 2. Because orders are sharded by user, the whole order history comes from one node." },
      { title: "Writes stay local", detail: "Creating an order for user 123 also goes to Shard 2, inside a normal single-node ACID transaction." },
      { title: "Lookups without the key", detail: "Support staff search by `order_id`. CDC streams every shard's changes into a global index that maps order_id → user_id, so the service can find the right shard." },
      { title: "Rebalancing", detail: "When Shard 0 fills up, the rebalancer copies some buckets to a new shard, streams ongoing changes, then flips the map entries. Routers pick up the new map within seconds." },
    ],
    cases: [
      { scenario: "One tenant/user is 1,000× bigger than others", handling: "Hash sharding still sends all their rows to one shard. Give whales a dedicated shard through the directory, or add a sub-key (user_id + month) for their data." },
      { scenario: "Sequential keys create a hot shard", handling: "Range-sharding on timestamps sends all new writes to the last shard. Hash the key, or prefix it with a hash bucket." },
      { scenario: "A shard's primary fails", handling: "Each shard has its own replicas and failover. Only users in that shard's buckets are affected during failover, typically seconds." },
      { scenario: "A query needs data from all shards", handling: "Scatter-gather with timeouts and partial results for dashboards; better, precompute it in a warehouse or search index fed by CDC." },
      { scenario: "Router has a stale shard map during migration", handling: "The old shard rejects writes for moved buckets with a 'moved' error that includes the new location; the router refreshes its map and retries." },
      { scenario: "Transaction spanning two users on different shards", handling: "Redesign to keep it on one shard if possible; otherwise use a saga with compensating actions or two-phase commit for rare cases." },
      { scenario: "Global unique constraint (e.g. email)", handling: "Keep a separate small table sharded by email (or a uniqueness service) and reserve the value before creating the user." },
    ],
    tradeoffs: [
      { option: "Hash sharding", pros: "Uniform distribution; no hot ranges", cons: "Range queries hit all shards; needs virtual buckets for painless rebalancing" },
      { option: "Range sharding", pros: "Fast range scans; easy to split hot ranges", cons: "Sequential keys create hot spots" },
      { option: "Directory-based", pros: "Move any key or tenant individually", cons: "Directory must be extremely available and fast" },
      { option: "Not sharding (replicas + cache)", pros: "Much simpler operations and queries", cons: "Write throughput and storage capped by one primary" },
    ],
    interviewQuestions: [
      { question: "How do you choose a shard key for a chat app?", answer: "conversation_id: reading a conversation's messages is the dominant query and always includes it, cardinality is huge, and load spreads evenly except for very large groups, which can be split by time." },
      { question: "Why use virtual buckets instead of hash(key) % number_of_shards?", answer: "With modulo N, changing N remaps almost every key. With a fixed number of buckets, adding a shard only moves some buckets and updates the map." },
      { question: "How do you query by a field that isn't the shard key?", answer: "Maintain a global secondary index (lookup table or search index) updated by CDC, or accept a scatter-gather query if it's rare and latency-tolerant." },
      { question: "How do you reshard with zero downtime?", answer: "Copy the data for the moving buckets, stream ongoing changes until caught up, briefly block or redirect writes to flip the map, verify, then delete the old copy." },
      { question: "What breaks when you shard?", answer: "Cross-shard joins, transactions, global unique constraints, and auto-increment IDs. Each needs a replacement: application joins, sagas, uniqueness services, and globally unique IDs (Snowflake/UUID)." },
    ],
    keyTakeaways: [
      "Shard to scale writes and storage; use replicas and caches for reads first.",
      "The shard key must have high cardinality, even load, and match the hottest query.",
      "Use virtual buckets plus a shard map so rebalancing moves buckets, not every key.",
      "Cross-shard queries, transactions and uniqueness need explicit solutions.",
      "Plan resharding from day one: copy, stream changes, flip the map, clean up.",
    ],
    challenges: [
      {
        id: "whale-tenant",
        title: "Handle a whale customer",
        level: "Intermediate",
        description: "One enterprise customer now generates 30% of all orders and overloads their shard.",
        requirements: [
          "Detect hot buckets and tenants from shard metrics",
          "Move the whale to a dedicated shard using the directory",
          "Explain how to split their data further if one shard isn't enough",
        ],
        hints: ["Directory overrides take precedence over hash buckets.", "A composite key (tenant_id, month) splits a single tenant's data over time."],
      },
      {
        id: "analytics",
        title: "Cross-shard analytics",
        level: "Intermediate",
        description: "Finance wants daily revenue by country across all users, without slowing down the shards.",
        requirements: [
          "Stream all shard changes to a data warehouse",
          "Run aggregations there, never on the production shards",
          "State how fresh the numbers are",
        ],
        hints: ["CDC → Kafka → warehouse (BigQuery/Snowflake/ClickHouse).", "Hourly freshness is usually fine for finance dashboards."],
      },
      {
        id: "global-ids",
        title: "Globally unique order IDs",
        level: "Beginner",
        description: "Each shard uses auto-increment, so order #1001 exists on every shard. Replace it with globally unique, roughly time-ordered IDs.",
        requirements: [
          "Choose an ID scheme (Snowflake, ULID, UUIDv7)",
          "Explain how IDs stay unique without a central bottleneck",
          "Optionally embed the shard or bucket in the ID to route by ID alone",
        ],
        hints: ["Snowflake: 41-bit timestamp + 10-bit machine ID + 12-bit sequence.", "Encoding the bucket in the ID removes the need for a global lookup."],
      },
      {
        id: "geo-residency",
        title: "Data residency by region",
        level: "Advanced",
        description: "EU users' data must stay in the EU. Add geographic partitioning on top of the existing hash sharding.",
        requirements: [
          "A home region per user, stored in the directory",
          "Separate shard sets per region",
          "Routing for a user who travels to another region",
        ],
        hints: ["Route to the home region even if the request arrives elsewhere.", "Global data (product catalog) can still be replicated everywhere."],
      },
    ],
  },
  {
    id: "replication",
    category: "concepts",
    title: "Replication",
    summary:
      "Keep copies of data on multiple machines for durability, availability and read scaling. Single-leader, multi-leader and leaderless replication trade latency, consistency and complexity differently.",
    level: "Intermediate",
    minutes: 22,
    lesson: [
      {
        heading: "1. Why replicate",
        bullets: [
          "**Durability:** survive disk and machine loss without losing committed data.",
          "**Availability:** keep serving when a node, rack or data center fails.",
          "**Read scaling:** spread read traffic over many copies.",
          "**Latency:** place copies close to users in other regions.",
        ],
        paragraphs: [
          "Replication does **not** scale writes: every write must eventually be applied on every copy. For that you need sharding.",
        ],
      },
      {
        heading: "2. Single-leader (primary–replica)",
        paragraphs: [
          "One node, the leader, accepts all writes and streams its change log (Postgres WAL, MySQL binlog) to followers, which apply it in order. Reads can go to the leader (fresh) or followers (possibly stale). This is the default for relational databases: easy to reason about, no write conflicts.",
        ],
      },
      {
        heading: "3. Synchronous vs asynchronous",
        table: {
          headers: ["Mode", "Write latency", "Data loss on leader failure", "Typical use"],
          rows: [
            ["Synchronous", "Waits for replica ack (+1–2ms same region)", "None for acked writes", "Standby for failover"],
            ["Asynchronous", "Leader only", "Last few ms–s of writes", "Read replicas, cross-region copies"],
            ["Semi-sync (1 sync + N async)", "Waits for one replica", "None if the sync replica survives", "Common production setup"],
          ],
        },
        callout: {
          kind: "warning",
          text: "Fully synchronous replication to every replica means any slow replica slows every write, and a dead one blocks writes. Most systems use one synchronous standby and asynchronous read replicas.",
        },
      },
      {
        heading: "4. Replication lag and its anomalies",
        paragraphs: [
          "Asynchronous followers are usually milliseconds behind, but lag can grow to seconds or minutes under load, long queries or network trouble. That produces user-visible anomalies:",
        ],
        bullets: [
          "**Reading your own write fails:** a user updates their profile and the next page, served by a replica, shows the old value. Fix: route that user's reads to the leader for a short window, or wait until the replica's position (LSN) passes the write.",
          "**Time going backwards:** consecutive reads hit replicas with different lag. Fix: pin a user's session to one replica (monotonic reads).",
          "**Causality violations:** a reply appears before the message it answers. Fix: route causally related reads consistently or use causal tokens.",
        ],
      },
      {
        heading: "5. Failover",
        paragraphs: [
          "When the leader dies, a follower must be promoted: **detect** the failure (missed heartbeats, typically 10–30s), **elect** the most up-to-date follower, **reconfigure** clients to write to it, and **fence** the old leader so it can't accept writes if it comes back.",
        ],
        bullets: [
          "Use a consensus store (etcd, ZooKeeper, Consul) for leader election, e.g. Patroni for Postgres.",
          "**Split brain** (two leaders) corrupts data. Prevent it with leases and fencing tokens.",
          "With async replication, promoting a follower can lose the last un-replicated writes. Decide whether that's acceptable (RPO) and how fast recovery must be (RTO).",
        ],
      },
      {
        heading: "6. Multi-leader and leaderless replication",
        bullets: [
          "**Multi-leader:** several nodes (often one per region) accept writes and replicate to each other. Low local write latency and region independence, but concurrent writes to the same row **conflict** and need resolution (last-write-wins, merge, CRDTs).",
          "**Leaderless (Dynamo-style):** clients write to N replicas and wait for W acks; reads ask R replicas. R + W > N gives overlapping quorums. Repairs happen through read repair, hinted handoff and anti-entropy (Merkle trees). Used by Cassandra and DynamoDB.",
        ],
        table: {
          headers: ["Model", "Write conflicts", "Failover", "Best for"],
          rows: [
            ["Single-leader", "None", "Needs promotion", "Most OLTP databases"],
            ["Multi-leader", "Must resolve", "Each region independent", "Multi-region writes, offline clients"],
            ["Leaderless", "Must resolve (LWW, vectors)", "None needed", "High-availability, high-write workloads"],
          ],
        },
      },
    ],
    architecture: {
      caption:
        "PostgreSQL with a synchronous standby for zero-loss failover, async read replicas for scaling, a cross-region DR replica, consensus-based failover (Patroni + etcd), and LSN tracking for read-your-writes.",
      nodes: [
        { id: "client", kind: "client", label: "App Clients", x: 0, y: 280 },
        { id: "lb", kind: "lb", x: 260, y: 260 },
        { id: "app", kind: "service", label: "App Service", x: 520, y: 280 },
        { id: "lsn", kind: "cache", label: "Redis: last write LSN", x: 520, y: 420 },
        { id: "failover", kind: "scheduler", label: "Patroni (failover)", x: 780, y: 0 },
        { id: "etcd", kind: "nosql", label: "etcd (leader lease)", x: 1045, y: 0 },
        { id: "proxy", kind: "gateway", label: "DB Proxy / Router", x: 780, y: 280 },
        { id: "primary", kind: "sql", label: "Primary", x: 1045, y: 275 },
        { id: "standby", kind: "sql", label: "Sync Standby", x: 1045, y: 420 },
        { id: "r1", kind: "sql", label: "Read Replica 1", x: 1305, y: 135 },
        { id: "r2", kind: "sql", label: "Read Replica 2", x: 1305, y: 275 },
        { id: "dr", kind: "sql", label: "DR Region Replica", x: 1305, y: 560 },
        { id: "monitor", kind: "monitoring", label: "Replication Lag", x: 780, y: 560 },
      ],
      edges: [
        ["client", "lb"],
        ["lb", "app"],
        ["app", "proxy", "SQL"],
        ["app", "lsn", "track LSN"],
        ["proxy", "primary", "writes"],
        ["proxy", "r1", "reads"],
        ["primary", "standby", "sync WAL"],
        ["primary", "r2", "async WAL"],
        ["primary", "dr", "async, cross-region"],
        ["failover", "primary", "health check"],
        ["failover", "etcd", "leader lease"],
        ["standby", "monitor", "lag metrics"],
      ],
    },
    walkthrough: [
      { title: "Write path", detail: "The app sends a write through the DB proxy to the primary. The commit is acknowledged only after the synchronous standby has the WAL record on disk." },
      { title: "Remember the write position", detail: "The app stores the commit's LSN for that user in Redis with a short TTL, so later reads can check freshness." },
      { title: "Async fan-out", detail: "The primary streams WAL asynchronously to read replicas and the cross-region DR replica; they usually lag by milliseconds." },
      { title: "Read path", detail: "Reads go to a read replica via the proxy. If the user wrote recently, the proxy picks a replica whose replay LSN is past the stored one, or falls back to the primary." },
      { title: "Health and leadership", detail: "Patroni holds a leader lease in etcd for the primary and checks its health every few seconds." },
      { title: "Failover", detail: "If the primary stops renewing its lease, Patroni promotes the sync standby (which has every acknowledged write), updates the proxy, and fences the old primary." },
      { title: "Monitoring", detail: "Replication lag per replica is graphed and alerted; replicas lagging beyond a threshold are removed from the read pool." },
    ],
    cases: [
      { scenario: "Primary crashes", handling: "Patroni detects the lost lease within ~10–30 seconds and promotes the sync standby with zero data loss; writes resume once the proxy points at the new primary." },
      { scenario: "Old primary comes back after failover", handling: "It finds it no longer holds the etcd lease, demotes itself, and rejoins as a replica (pg_rewind), so there is no split brain." },
      { scenario: "Sync standby is down", handling: "Writes would block. Configure Postgres to fall back to another candidate standby (synchronous_standby_names with ANY 1) or degrade to async with an alert." },
      { scenario: "A read replica lags by 2 minutes", handling: "Lag monitoring removes it from the read pool; reads go to healthy replicas until it catches up." },
      { scenario: "User doesn't see their own update", handling: "The stored LSN makes the proxy choose a caught-up replica or the primary for that user's next reads." },
      { scenario: "The whole primary region goes down", handling: "Promote the DR replica manually or automatically; accept losing the last seconds of async-replicated writes (state the RPO, e.g. < 5s)." },
      { scenario: "Long analytics query on a replica delays replay", handling: "Run analytics on a dedicated replica or warehouse, and configure query cancellation for replay conflicts." },
    ],
    tradeoffs: [
      { option: "Synchronous replication", pros: "No lost writes on failover", cons: "Higher write latency; availability tied to the standby" },
      { option: "Asynchronous replication", pros: "Fast writes; replicas can be far away", cons: "Replication lag; possible data loss on failover" },
      { option: "Multi-leader", pros: "Local writes in every region; region independence", cons: "Write conflicts; complex resolution" },
      { option: "Leaderless quorums", pros: "No failover needed; tunable consistency", cons: "Conflict resolution; repairs; weaker semantics" },
    ],
    interviewQuestions: [
      { question: "Does adding read replicas help a write-heavy system?", answer: "No. Every replica must apply every write, so replicas scale reads only. Write scaling needs sharding or a different data model." },
      { question: "How do you prevent split brain during failover?", answer: "Use a consensus-based lease: only the node holding the lease may act as leader, and writes carry a fencing token (epoch) that storage rejects if it's stale." },
      { question: "A user updates their name and still sees the old one. Why, and how do you fix it?", answer: "Their read hit an asynchronous replica that hadn't replayed the write. Route their reads to the primary briefly, or wait for a replica whose LSN has passed the write." },
      { question: "What are RPO and RTO in a replication design?", answer: "RPO is how much data you can afford to lose (zero with sync replication, seconds with async). RTO is how long recovery may take (seconds for automated failover, minutes for manual DR)." },
      { question: "When would you choose multi-leader replication?", answer: "When users in several regions need low-latency writes or the system must work offline (collaborative apps), and you can define conflict resolution for concurrent edits." },
    ],
    keyTakeaways: [
      "Replication gives durability, availability and read scaling, not write scaling.",
      "Use one synchronous standby for zero-loss failover and async replicas for reads.",
      "Plan for replication-lag anomalies: read-your-writes, monotonic reads.",
      "Automate failover with consensus and fence the old leader to avoid split brain.",
      "Multi-leader and leaderless designs trade conflict handling for availability and locality.",
    ],
    challenges: [
      {
        id: "active-active",
        title: "Active-active writes in two regions",
        level: "Advanced",
        description: "Users in Asia and Europe both need < 50ms writes. Extend the system to accept writes in both regions.",
        requirements: [
          "A primary per region with bidirectional replication, or a home-region-per-user design",
          "A conflict resolution strategy for rows edited in both regions",
          "Explain which data must never conflict (e.g. balances) and how you protect it",
        ],
        hints: ["Assigning each user a home region avoids most conflicts.", "Keep money movements single-leader even if profiles are multi-leader."],
      },
      {
        id: "zero-downtime-upgrade",
        title: "Zero-downtime major version upgrade",
        level: "Intermediate",
        description: "Upgrade PostgreSQL to a new major version without stopping writes for more than a few seconds.",
        requirements: [
          "Build a new-version replica using logical replication",
          "Verify data and lag before switching",
          "Switch traffic through the proxy and keep a rollback path",
        ],
        hints: ["Physical replication doesn't work across major versions; logical replication does.", "Pause writes briefly, wait for lag = 0, flip the proxy."],
      },
      {
        id: "delayed-replica",
        title: "Protect against accidental deletes",
        level: "Beginner",
        description: "An engineer ran `DELETE` without a `WHERE`, and replication copied it everywhere instantly. Extend the design to recover from operator mistakes.",
        requirements: [
          "Add a delayed replica (e.g. 1 hour behind)",
          "Point-in-time recovery from base backups + archived WAL",
          "A runbook for restoring a single table",
        ],
        hints: ["Postgres `recovery_min_apply_delay` creates a delayed replica.", "Replication is not a backup: test restores regularly."],
      },
    ],
  },
];
