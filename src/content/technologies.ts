import type { Topic } from "./types";

export const technologyTopics: Topic[] = [
  // ---------------------------------------------------------------- Redis
  {
    id: "redis",
    category: "technologies",
    title: "Redis",
    summary:
      "An in-memory data structure server that doubles as cache, session store, rate limiter, leaderboard, lock manager and pub/sub bus. Learn which structure fits which job, and where Redis bites.",
    level: "Beginner",
    minutes: 22,
    lesson: [
      {
        heading: "1. What Redis is (and isn't)",
        paragraphs: [
          "Redis keeps all data **in RAM** and executes commands on a **single thread** per shard. That gives sub-millisecond latency (typically 0.1–0.5ms inside a data centre) and makes every individual command **atomic**: no two commands ever interleave.",
          "It is not just a key-value cache. Redis exposes data structures (strings, hashes, lists, sets, sorted sets, streams, geo, HyperLogLog) with server-side operations on them. Choosing the right structure is what turns Redis from a cache into a building block.",
        ],
        callout: {
          kind: "warning",
          text: "RAM is roughly 10–30× more expensive than SSD per GB. Redis is usually a **derived** store in front of a durable database, not the system of record.",
        },
      },
      {
        heading: "2. Data structures and what they are for",
        table: {
          headers: ["Structure", "Key commands", "Typical use"],
          rows: [
            ["String", "GET, SET EX, INCR, SETNX", "Cache entries, counters, rate limits, locks"],
            ["Hash", "HSET, HGET, HINCRBY", "Session objects, user profiles, per-field updates"],
            ["List", "LPUSH, LRANGE, LTRIM, BRPOP", "Recent-activity feeds, simple job queues"],
            ["Set", "SADD, SISMEMBER, SINTER", "Unique visitors, tags, 'mutual friends'"],
            ["Sorted Set", "ZADD, ZINCRBY, ZREVRANGE, ZRANK", "Leaderboards, priority queues, time-ordered indexes"],
            ["Stream", "XADD, XREADGROUP, XACK", "Durable event log with consumer groups"],
            ["Geo", "GEOADD, GEOSEARCH", "Nearby drivers / stores"],
            ["HyperLogLog", "PFADD, PFCOUNT", "Approximate unique counts in 12 KB with ~0.81% error"],
          ],
        },
      },
      {
        heading: "3. Caching patterns",
        paragraphs: [
          "The default is **cache-aside**: read Redis; on a miss, read the database and write the value back with a TTL. On updates, write the database then **delete** the cache key (deleting is safer than overwriting because it avoids racing writers leaving stale data).",
        ],
        code: {
          language: "text",
          content: `GET product:42            -> nil (miss)
SELECT * FROM products WHERE id = 42
SET product:42 "<json>" EX 300   # 5 minute TTL, plus ±10% jitter

# on update
UPDATE products ...; DEL product:42`,
        },
        bullets: [
          "**TTL jitter** spreads expirations so thousands of keys don't expire in the same second.",
          "**Eviction policy** `allkeys-lru` or `allkeys-lfu` lets Redis drop cold keys when memory is full.",
          "**Request coalescing** (one fetch per key, others wait) prevents a thundering herd when a hot key expires.",
        ],
      },
      {
        heading: "4. Counters, rate limits and leaderboards",
        paragraphs: [
          "Because `INCR` is atomic, a fixed-window rate limiter is two commands: `INCR rl:{user}:{minute}` then `EXPIRE` on first use. For sliding windows or token buckets, run the logic in a **Lua script** so the read-modify-write happens atomically on the server.",
          "Sorted sets keep members ordered by score in O(log N). `ZINCRBY lb:weekly 50 user:7` updates a score; `ZREVRANGE lb:weekly 0 99 WITHSCORES` returns the top 100; `ZREVRANK` returns a player's rank. Ten million members fit in roughly 1 GB.",
        ],
      },
      {
        heading: "5. Distributed locks",
        paragraphs: [
          "`SET lock:order:42 <random-token> NX PX 30000` acquires a lock only if it doesn't exist, with a 30-second lease so a crashed holder can't block forever. Release it with a Lua script that deletes the key **only if the token matches**, so you never delete someone else's lock.",
        ],
        callout: {
          kind: "warning",
          text: "A lease can expire while the holder is paused (GC, network). For correctness-critical work, pass a **fencing token** (an increasing number) to the database and reject writes with an older token. Redis locks are best for efficiency (avoiding duplicate work), not as the only guard for money.",
        },
      },
      {
        heading: "6. Persistence and replication",
        bullets: [
          "**RDB snapshots:** periodic fork-and-dump. Compact and fast to restart, but you lose writes since the last snapshot.",
          "**AOF (append-only file):** logs every write; `appendfsync everysec` loses at most ~1 second of writes.",
          "**Replication:** asynchronous primary → replicas. **Sentinel** watches the primary and promotes a replica on failure (writes acknowledged just before failover can be lost).",
        ],
      },
      {
        heading: "7. Scaling with Redis Cluster",
        paragraphs: [
          "Redis Cluster splits the keyspace into **16,384 hash slots** (`CRC16(key) mod 16384`) spread across primaries, each with its own replicas. Clients learn the slot map and talk to the right node directly.",
          "Multi-key commands and Lua scripts only work if all keys are in the same slot. Use **hash tags**, e.g. `cart:{user42}:items` and `cart:{user42}:total`, so only the part inside `{}` is hashed.",
        ],
      },
      {
        heading: "8. Common pitfalls",
        bullets: [
          "**Big keys:** a 50 MB hash or a list with millions of elements blocks the single thread on read/delete. Split them, and use `UNLINK` for async deletes.",
          "**Hot keys:** one key getting 100k ops/sec saturates one shard. Replicate it under several keys or add an in-process cache.",
          "**Slow commands:** `KEYS *` and huge `SMEMBERS` freeze the server. Use `SCAN`.",
          "**Pub/Sub is fire-and-forget:** subscribers that are offline miss messages. Use Streams when delivery matters.",
        ],
      },
    ],
    architecture: {
      caption:
        "One gaming/e-commerce backend using Redis in six roles: cache, sessions, rate limits, leaderboard, locks and pub/sub. PostgreSQL remains the source of truth.",
      nodes: [
        { id: "client", kind: "mobile", label: "Mobile / Web", x: 0, y: 280 },
        { id: "lb", kind: "lb", x: 260, y: 265 },
        { id: "api", kind: "service", label: "API Service", x: 520, y: 280 },
        { id: "db", kind: "sql", label: "PostgreSQL", x: 525, y: 0 },
        { id: "cache", kind: "cache", label: "Redis: Cache", x: 780, y: 0 },
        { id: "sessions", kind: "cache", label: "Redis: Sessions", x: 780, y: 140 },
        { id: "ratelimit", kind: "cache", label: "Redis: Rate Limits", x: 780, y: 280 },
        { id: "leaderboard", kind: "cache", label: "Redis: Leaderboard", x: 780, y: 420 },
        { id: "pubsub", kind: "cache", label: "Redis: Pub/Sub", x: 780, y: 560 },
        { id: "ws", kind: "websocket", label: "Live Updates (WS)", x: 1040, y: 560 },
        { id: "worker", kind: "worker", label: "Checkout Worker", x: 520, y: 560 },
        { id: "lock", kind: "cache", label: "Redis: Locks", x: 260, y: 560 },
      ],
      edges: [
        ["client", "lb", "HTTPS"],
        ["lb", "api"],
        ["api", "cache", "cache-aside"],
        ["api", "sessions", "session lookup"],
        ["api", "ratelimit", "INCR + EXPIRE"],
        ["api", "leaderboard", "ZINCRBY"],
        ["api", "db", "on miss / writes"],
        ["api", "worker", "checkout job"],
        ["worker", "lock", "SET NX PX"],
        ["worker", "pubsub", "PUBLISH"],
        ["pubsub", "ws", "SUBSCRIBE"],
      ],
    },
    walkthrough: [
      { title: "Rate limit first", detail: "Every request runs `INCR rl:{apiKey}:{minute}` (with `EXPIRE 60` on first hit). Over 100? Return `429` before doing any real work." },
      { title: "Load the session", detail: "The API reads `HGETALL session:{token}` instead of hitting the database. Sessions carry a sliding TTL refreshed on each request." },
      { title: "Read through the cache", detail: "Product and profile reads use cache-aside against `Redis: Cache`; misses read PostgreSQL and populate the key with a jittered TTL." },
      { title: "Update the leaderboard", detail: "When a player scores, the API calls `ZINCRBY lb:weekly` and can answer 'top 100' and 'my rank' in O(log N)." },
      { title: "Serialize checkout", detail: "The checkout worker takes `SET lock:cart:{user} token NX PX 30000` so a double-click never charges twice, then commits the order in PostgreSQL." },
      { title: "Broadcast the result", detail: "The worker publishes `order:{user}` on Pub/Sub; the WebSocket tier, subscribed to its connected users' channels, pushes the update to the client." },
    ],
    cases: [
      { scenario: "A hot product key expires during a sale", handling: "Thousands of requests miss at once. Use request coalescing (a short `SETNX` rebuild lock) or serve the stale value while one request refreshes it." },
      { scenario: "Redis primary crashes", handling: "Sentinel/Cluster promotes a replica within seconds. Writes acknowledged in the last ~second may be lost, which is acceptable because Redis is a cache; sessions force a re-login at worst." },
      { scenario: "Memory fills up", handling: "With `maxmemory-policy allkeys-lfu`, Redis evicts the least frequently used keys. Alert at 80% usage; never run a cache with `noeviction`." },
      { scenario: "Lock holder pauses longer than the lease", handling: "Another worker acquires the lock. Guard the final DB write with a fencing token or a unique constraint on `(cart_id, attempt)` so the second write is rejected." },
      { scenario: "A celebrity's leaderboard entry is read 200k times/sec", handling: "Cache the top-100 response for 1 second in each API instance; the sorted set is only read once per second per instance." },
      { scenario: "WebSocket server restarts and misses Pub/Sub messages", handling: "Pub/Sub has no replay. The client re-fetches order status on reconnect, or switch the channel to a Redis Stream with consumer groups." },
      { scenario: "Cache and database disagree after an update", handling: "Write the DB first, then `DEL` the key. A short TTL bounds any remaining inconsistency (e.g. 5 minutes)." },
    ],
    tradeoffs: [
      { option: "Redis vs Memcached", pros: "Rich data structures, persistence, replication, Lua, pub/sub", cons: "Single-threaded per shard; Memcached is multi-threaded and simpler for pure caching" },
      { option: "RDB vs AOF persistence", pros: "RDB: compact, fast restart. AOF: at most ~1s of loss", cons: "RDB loses minutes of writes; AOF files are larger and replay is slower" },
      { option: "Redis lock vs DB row lock", pros: "Redis lock: fast, works across services and databases", cons: "Lease expiry can break mutual exclusion; DB locks are slower but transactional" },
      { option: "Pub/Sub vs Streams", pros: "Pub/Sub: zero storage, lowest latency", cons: "Pub/Sub drops messages for offline subscribers; Streams persist and support acknowledgements" },
    ],
    interviewQuestions: [
      { question: "Why is Redis so fast if it is single-threaded?", answer: "Data lives in memory, commands are simple O(1)/O(log N) operations, and an event loop avoids lock contention and context switches. The bottleneck is usually the network, not the CPU." },
      { question: "How would you build a leaderboard for 10 million players?", answer: "A sorted set per leaderboard: ZINCRBY to update, ZREVRANGE for the top N, ZREVRANK for a player's rank, all O(log N). Persist scores to the database asynchronously and rebuild the set from it after data loss." },
      { question: "How do you make a Redis lock safe?", answer: "SET with NX and a PX lease, a random token checked on release via Lua, and a fencing token validated by the resource being protected. For strict correctness rely on the database's constraints too." },
      { question: "What happens when a key in Redis Cluster gets too hot?", answer: "All its traffic lands on one shard regardless of cluster size. Mitigate by replicating the value under N suffixed keys and reading a random one, or by caching it in-process." },
      { question: "When would you not use Redis?", answer: "As the only store for data you can't lose, for datasets far larger than RAM budget, or for complex queries and joins. Those belong in a durable database." },
    ],
    keyTakeaways: [
      "Pick the data structure first: sorted sets for rankings, hashes for objects, INCR for counters.",
      "Every command is atomic; use Lua when you need multi-step atomic logic.",
      "Treat Redis as a fast, derived layer in front of a durable database.",
      "Plan for hot keys, big keys and thundering herds before they happen.",
      "Locks need leases, owner tokens and ideally fencing tokens.",
    ],
    challenges: [
      {
        id: "friends-leaderboard",
        title: "Friends-only leaderboard",
        level: "Intermediate",
        description: "Players want to see their rank among friends, not just globally. A player has up to 500 friends and the view must load in < 100ms.",
        requirements: [
          "Show where friend lists live and how they reach Redis",
          "Compute friend rankings without scanning the global sorted set",
          "Keep the global leaderboard unchanged",
        ],
        hints: ["`ZMSCORE lb:weekly friend1 friend2 ...` fetches 500 scores in one call; sort in the API.", "Alternatively maintain a per-user sorted set via fan-out on score updates, but think about the write cost."],
      },
      {
        id: "token-bucket",
        title: "Token-bucket rate limiting per plan",
        level: "Intermediate",
        description: "Replace the fixed-window limiter with token buckets: free users get 10 req/s with bursts of 20, paid users 100 req/s with bursts of 200.",
        requirements: [
          "Store bucket state (tokens, last refill time) per API key",
          "Refill and consume atomically in one round trip",
          "Return `Retry-After` and remaining quota headers",
        ],
        hints: ["A Lua script reading a hash `{tokens, ts}` keeps it atomic.", "Plan limits come from a config service, cached in the API."],
      },
      {
        id: "durable-notifications",
        title: "Durable live notifications",
        level: "Advanced",
        description: "Pub/Sub loses messages when a WebSocket server restarts. Make notifications survive restarts and let reconnecting clients catch up on the last 5 minutes.",
        requirements: [
          "Replace Pub/Sub with Redis Streams (or justify another log)",
          "Consumer groups so each WS server gets its share of messages",
          "Clients resume from their last seen message ID",
          "Trim streams to bound memory",
        ],
        hints: ["`XADD notif:{shard} MAXLEN ~ 100000 * ...` caps memory.", "Store the client's last-seen ID in the session hash."],
      },
      {
        id: "multi-region-sessions",
        title: "Sessions across two regions",
        level: "Advanced",
        description: "Users are served from US and EU regions. A user who fails over to the other region must stay logged in.",
        requirements: [
          "Decide between replicated sessions and stateless tokens",
          "Show how session writes propagate between regions",
          "Explain what happens on a region outage",
        ],
        hints: ["Signed JWTs remove the need for shared session storage, at the cost of harder revocation.", "Active-active Redis (CRDT-based) is an option if sessions must stay server-side."],
      },
    ],
  },

  // ---------------------------------------------------------------- Kafka
  {
    id: "kafka",
    category: "technologies",
    title: "Kafka and Message Queues",
    summary:
      "Decouple producers from consumers, absorb traffic spikes and fan one event out to many services. Covers partitions, consumer groups, ordering, delivery semantics, the outbox pattern and dead-letter queues.",
    level: "Intermediate",
    minutes: 25,
    lesson: [
      {
        heading: "1. Why put a queue in the middle?",
        bullets: [
          "**Asynchronous work:** sending emails or generating invoices shouldn't keep the user waiting.",
          "**Spike absorption:** producers write at 50k msgs/sec during a flash sale; consumers drain at their own pace.",
          "**Fan-out:** one `OrderPlaced` event feeds payments, inventory, email and analytics without the order service knowing about any of them.",
          "**Failure isolation:** if the email service is down for an hour, nothing upstream breaks; messages wait.",
        ],
      },
      {
        heading: "2. Kafka's model: an append-only log",
        paragraphs: [
          "A **topic** is split into **partitions**. Each partition is an ordered, append-only log stored on disk and replicated to (typically) 3 brokers. Messages get an increasing **offset** and are retained for a time (e.g. 7 days) whether or not anyone has read them, which means consumers can **replay** history.",
          "A **consumer group** shares the work: each partition is read by exactly one consumer in the group. A topic with 12 partitions supports at most 12 parallel consumers per group, so pick partition counts with growth in mind.",
        ],
        table: {
          headers: ["Concept", "What it means", "Design consequence"],
          rows: [
            ["Partition key", "hash(key) picks the partition", "All events for one order land in one partition, in order"],
            ["Offset", "Position in a partition", "Consumers commit offsets; restart resumes from there"],
            ["Replication factor 3, min.insync.replicas 2", "Writes survive one broker loss", "Use `acks=all` for events you can't lose"],
            ["Retention", "Time/size based", "Replay to rebuild a projection or backfill a new service"],
          ],
        },
      },
      {
        heading: "3. Ordering",
        paragraphs: [
          "Kafka guarantees order **only within a partition**. If `OrderCreated`, `OrderPaid` and `OrderShipped` must be processed in sequence, give them the same key (`order_id`). There is no global order across partitions, and you rarely need one.",
        ],
        callout: {
          kind: "warning",
          text: "Beware hot keys: if one seller produces 40% of events and you key by seller_id, one partition (and one consumer) does 40% of the work.",
        },
      },
      {
        heading: "4. Delivery semantics",
        bullets: [
          "**At-most-once:** commit the offset before processing. Crashes lose messages. Rarely what you want.",
          "**At-least-once:** process, then commit. Crashes cause **redelivery**, so consumers must be **idempotent**. This is the practical default.",
          "**Exactly-once:** Kafka transactions give exactly-once for Kafka-to-Kafka pipelines. Once you touch an external database or API, you are back to at-least-once plus idempotency.",
        ],
        code: {
          language: "sql",
          content: `-- Idempotent consumer: remember processed event IDs in the same transaction
BEGIN;
INSERT INTO processed_events(event_id) VALUES ('evt_81f2');  -- unique key; duplicate -> abort
UPDATE inventory SET reserved = reserved + 1 WHERE sku = 'A12';
COMMIT;`,
        },
      },
      {
        heading: "5. The dual-write problem and the outbox pattern",
        paragraphs: [
          "An order service that does `INSERT order` then `kafka.send(OrderCreated)` can crash between the two: the order exists but no event was ever published (or vice versa). You can't wrap a database and Kafka in one transaction.",
          "The **transactional outbox** fixes this: write the order **and** an `outbox` row in the same database transaction. A relay (polling or CDC with Debezium reading the WAL) publishes outbox rows to Kafka and marks them sent. Publishing may repeat, which is fine because consumers are idempotent.",
        ],
      },
      {
        heading: "6. Retries and dead-letter queues",
        paragraphs: [
          "A message that always fails (bad data, a bug) blocks its partition forever if you retry inline. Retry a few times with backoff, then move it to a **dead-letter topic** with the error attached, alert, and keep going. After a fix, replay the DLQ.",
        ],
      },
      {
        heading: "7. Kafka vs SQS vs RabbitMQ",
        table: {
          headers: ["", "Kafka", "SQS", "RabbitMQ"],
          rows: [
            ["Model", "Replayable partitioned log", "Managed queue, messages deleted on ack", "Broker with exchanges and routing"],
            ["Throughput", "Millions msgs/sec per cluster", "Practically unlimited (standard queues)", "Tens of thousands/sec per node"],
            ["Ordering", "Per partition", "FIFO queues per message group", "Per queue"],
            ["Replay", "Yes, within retention", "No", "No (streams plugin aside)"],
            ["Best for", "Event streaming, many consumers, analytics", "Simple job queues on AWS with zero ops", "Complex routing, per-message TTL/priority"],
          ],
        },
      },
    ],
    architecture: {
      caption:
        "Order events flow from a transactional outbox into Kafka and fan out to independent consumer groups. Failing messages go to a DLQ; consumer lag is monitored.",
      nodes: [
        { id: "client", kind: "mobile", label: "Shop App", x: 0, y: 140 },
        { id: "order", kind: "service", label: "Order Service", x: 260, y: 140 },
        { id: "db", kind: "sql", label: "Orders DB + Outbox", x: 265, y: 280 },
        { id: "relay", kind: "worker", label: "Outbox Relay (CDC)", x: 520, y: 280 },
        { id: "kafka", kind: "queue", label: "Kafka: order-events", x: 780, y: 140 },
        { id: "payment", kind: "worker", label: "Payment Consumer", x: 1040, y: 0 },
        { id: "inventory", kind: "worker", label: "Inventory Consumer", x: 1040, y: 140 },
        { id: "email", kind: "worker", label: "Email Consumer", x: 1040, y: 280 },
        { id: "stream", kind: "stream", label: "Fraud Stream Job", x: 1040, y: 420 },
        { id: "invdb", kind: "nosql", label: "Inventory DB", x: 1300, y: 135 },
        { id: "dlq", kind: "queue", label: "Dead Letter Queue", x: 1300, y: 280 },
        { id: "warehouse", kind: "warehouse", label: "Data Warehouse", x: 1300, y: 420 },
        { id: "monitoring", kind: "monitoring", label: "Consumer Lag Alerts", x: 780, y: 420 },
      ],
      edges: [
        ["client", "order", "POST /orders"],
        ["order", "db", "tx: order + outbox"],
        ["db", "relay", "read WAL"],
        ["relay", "kafka", "publish (key=order)"],
        ["kafka", "payment"],
        ["kafka", "inventory"],
        ["kafka", "email"],
        ["kafka", "stream"],
        ["inventory", "invdb", "reserve stock"],
        ["email", "dlq", "after 5 retries"],
        ["stream", "warehouse"],
        ["kafka", "monitoring", "lag metrics"],
      ],
    },
    walkthrough: [
      { title: "Accept the order", detail: "`POST /orders` arrives. In one database transaction the Order Service inserts the order row and an `outbox` row containing the `OrderCreated` event." },
      { title: "Relay the event", detail: "The relay tails the database WAL (Debezium) and publishes each outbox row to `order-events` with key `order_id`, using `acks=all`." },
      { title: "Partition and replicate", detail: "Kafka hashes the key to one of 24 partitions and replicates the write to 3 brokers. All events for the same order stay in order." },
      { title: "Fan out to consumer groups", detail: "Payment, Inventory, Email and Fraud each run as a separate consumer group, so each gets every event and scales independently." },
      { title: "Process idempotently", detail: "Each consumer records the event ID in its own database within the same transaction as its side effect, then commits the Kafka offset." },
      { title: "Handle poison messages", detail: "The email consumer retries with exponential backoff; after 5 failures it publishes the message to the DLQ with the error, and moves on." },
      { title: "Watch the lag", detail: "Monitoring tracks the gap between the latest offset and each group's committed offset. Lag over 60 seconds pages the owning team." },
    ],
    cases: [
      { scenario: "Order Service crashes after the DB commit but before publishing", handling: "Nothing is lost: the event sits in the outbox and the relay publishes it when it catches up." },
      { scenario: "A consumer crashes after its side effect but before committing the offset", handling: "The message is redelivered. The idempotency table (unique event_id) makes the second attempt a no-op." },
      { scenario: "A broker dies", handling: "Partition leadership moves to an in-sync replica in seconds. With `acks=all` and `min.insync.replicas=2`, acknowledged writes are not lost." },
      { scenario: "Black Friday: 20× normal event rate", handling: "Kafka absorbs the burst on disk; consumers fall behind and catch up later. Scale consumer instances up to the partition count." },
      { scenario: "A malformed event keeps failing", handling: "It goes to the DLQ after bounded retries instead of blocking the partition. Engineers fix the bug and replay the DLQ." },
      { scenario: "A new team needs all orders from the last 7 days", handling: "They create a new consumer group starting at the earliest offset and replay history, with no change to producers." },
      { scenario: "Consumer group rebalance during a deploy", handling: "Partitions pause briefly while they are reassigned. Use cooperative rebalancing and static membership to minimise stop-the-world pauses." },
    ],
    tradeoffs: [
      { option: "Kafka vs SQS", pros: "Kafka: replay, many independent consumers, very high throughput", cons: "Kafka needs partition planning and operations; SQS is zero-ops but has no replay or fan-out without SNS" },
      { option: "Outbox vs direct publish", pros: "Outbox: no lost or phantom events", cons: "Extra table, relay process and a little latency (tens to hundreds of ms)" },
      { option: "More partitions", pros: "More consumer parallelism and throughput", cons: "More open files, longer leader elections; you can add partitions later but that remaps keys" },
      { option: "At-least-once + idempotency vs exactly-once", pros: "Simple, works with any sink", cons: "Every consumer must implement dedupe; exactly-once only covers Kafka-to-Kafka" },
    ],
    interviewQuestions: [
      { question: "How do you guarantee events for one order are processed in order?", answer: "Use order_id as the partition key so all its events go to one partition, which is consumed by a single consumer in the group, in offset order." },
      { question: "What is consumer lag and why does it matter?", answer: "The difference between the newest offset and the group's committed offset. Growing lag means consumers can't keep up; alert on it and scale consumers or fix slow processing." },
      { question: "How do you avoid publishing an event for a transaction that rolled back?", answer: "Transactional outbox: the event is a row in the same transaction, so it exists only if the transaction commits. A relay publishes it afterwards." },
      { question: "How many partitions would you create?", answer: "Enough for peak consumer parallelism with headroom: e.g. if one consumer handles 2k msgs/sec and peak is 30k, you need 15; choose 24–32 to allow growth." },
      { question: "When would you pick RabbitMQ or SQS over Kafka?", answer: "For simple task queues with per-message acks, priorities or delays, and no need for replay or many consumer groups, especially when you want minimal operations." },
    ],
    keyTakeaways: [
      "Queues buy decoupling, spike absorption and fan-out at the cost of eventual consistency.",
      "Order is per partition: choose the partition key deliberately.",
      "Assume at-least-once delivery; make every consumer idempotent.",
      "Use the outbox pattern to publish events reliably from a database transaction.",
      "Bound retries, use a DLQ, and monitor consumer lag.",
    ],
    challenges: [
      {
        id: "order-saga",
        title: "Order saga with compensation",
        level: "Advanced",
        description: "Payment can fail after inventory was reserved. Implement a choreographed saga so a failed payment releases stock and cancels the order.",
        requirements: [
          "Define the events: OrderCreated, StockReserved, PaymentFailed, StockReleased, OrderCancelled",
          "Show which service reacts to which event",
          "Handle a compensation message being delivered twice",
          "Expose saga status to the user",
        ],
        hints: ["Each step emits its own event via its own outbox.", "A saga state table keyed by order_id makes status queries easy."],
      },
      {
        id: "delayed-reminders",
        title: "Abandoned-cart reminders after 24 hours",
        level: "Intermediate",
        description: "Send a reminder email if a cart is not checked out within 24 hours. Kafka has no native delayed delivery.",
        requirements: [
          "Decide how to schedule a message for the future",
          "Cancel the reminder if the user checks out",
          "Handle millions of pending reminders",
        ],
        hints: ["Store due reminders in a table indexed by due_at and poll with a scheduler.", "On checkout, mark the reminder cancelled; the sender checks before sending."],
      },
      {
        id: "realtime-sales-dashboard",
        title: "Real-time sales dashboard",
        level: "Intermediate",
        description: "Managers want revenue per minute by category, updated every 5 seconds, plus a full history for reports.",
        requirements: [
          "A stream processing job with windowed aggregation",
          "A store for aggregates optimised for time-range queries",
          "A path for raw events into the warehouse",
        ],
        hints: ["Tumbling 1-minute windows in Flink or Kafka Streams.", "Late events: allow a grace period, then update the window."],
      },
      {
        id: "schema-evolution",
        title: "Safe schema evolution",
        level: "Intermediate",
        description: "Ten teams consume order events. Adding or renaming a field must never break a consumer.",
        requirements: [
          "Introduce a schema registry and a serialization format",
          "Define compatibility rules for changes",
          "Explain how a breaking change is rolled out",
        ],
        hints: ["Avro or Protobuf with backward compatibility: only add optional fields.", "Breaking change: publish to a new topic version and migrate consumers."],
      },
    ],
  },

  // ---------------------------------------------------------------- SQL vs NoSQL
  {
    id: "sql-vs-nosql",
    category: "technologies",
    title: "SQL vs NoSQL: Choosing a Database",
    summary:
      "PostgreSQL, DynamoDB, Cassandra and MongoDB each win for different access patterns. Learn to choose from the queries you need, the transactions you require and the write volume you expect.",
    level: "Beginner",
    minutes: 24,
    lesson: [
      {
        heading: "1. Start from access patterns, not brands",
        paragraphs: [
          "Before naming a database, list the **queries** the feature needs, how often each runs, the expected data size and the consistency each one requires. The right database is the one that answers your hottest queries with a single, indexed lookup.",
        ],
        bullets: [
          "Do you need **multi-row transactions** (money, inventory)?",
          "Do you need **ad-hoc queries and joins** (admin tools, reporting)?",
          "Is the workload **write-heavy** beyond one machine (100k+ writes/sec)?",
          "Is every query a **lookup by a known key**?",
        ],
      },
      {
        heading: "2. Relational databases (PostgreSQL, MySQL)",
        paragraphs: [
          "Tables, schemas, joins, secondary indexes and **ACID transactions**. A single well-tuned PostgreSQL node handles tens of thousands of simple queries per second and several TB of data; read replicas multiply read capacity.",
          "PostgreSQL also covers many 'NoSQL' needs: `JSONB` columns for flexible attributes, GIN indexes for full-text and arrays, PostGIS for geo.",
        ],
        callout: {
          kind: "tip",
          text: "In interviews, 'PostgreSQL, plus a cache and read replicas' is a strong default. Reach for NoSQL when you can name the specific limit you are hitting.",
        },
      },
      {
        heading: "3. Key-value / document at scale (DynamoDB)",
        paragraphs: [
          "Items are addressed by a **partition key** (and optional sort key). Reads and writes by key are single-digit milliseconds at any scale, with automatic partitioning and no servers to manage.",
          "You model the table around queries: `PK = USER#42`, `SK = ORDER#2026-10-21#981` lets one query fetch a user's recent orders. Queries that don't match the key design need a **GSI** or a scan, which is the cost of that speed.",
        ],
      },
      {
        heading: "4. Wide-column (Cassandra, ScyllaDB)",
        paragraphs: [
          "Built for **massive write throughput** across many nodes and data centres, with no single leader (leaderless, tunable consistency). Data is partitioned by partition key and sorted within a partition by clustering columns, perfect for time-series, chat messages, activity logs and IoT readings.",
        ],
        code: {
          language: "sql",
          content: `CREATE TABLE messages (
  conversation_id uuid,
  message_id      timeuuid,
  sender_id       uuid,
  body            text,
  PRIMARY KEY ((conversation_id), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
-- one partition per conversation, newest first`,
        },
      },
      {
        heading: "5. Document stores (MongoDB)",
        paragraphs: [
          "JSON-like documents with nested fields and secondary indexes. Good when entities are naturally hierarchical and read as a whole (a product with variants and specs) and when the schema evolves quickly. Supports multi-document transactions, but heavy cross-document joins are a sign you wanted SQL.",
        ],
      },
      {
        heading: "6. Decision guide",
        table: {
          headers: ["Need", "Good fit", "Why"],
          rows: [
            ["Payments, orders, inventory", "PostgreSQL / MySQL", "ACID transactions, constraints, joins"],
            ["Shopping carts, sessions, user settings by ID", "DynamoDB", "Key lookups, elastic scale, no ops"],
            ["Chat messages, events, time-series at 100k+ writes/s", "Cassandra / ScyllaDB", "Linear write scaling, partition + sort"],
            ["Product catalog with varied attributes", "MongoDB or Postgres JSONB", "Flexible nested documents"],
            ["Full-text search, faceting", "Elasticsearch", "Inverted index (as a secondary store)"],
            ["Analytics over billions of rows", "Warehouse (BigQuery, Snowflake, ClickHouse)", "Columnar storage, scans and aggregates"],
          ],
        },
      },
      {
        heading: "7. Consistency and transactions",
        bullets: [
          "**Postgres:** serializable or read-committed transactions on one node; replicas are async (replication lag).",
          "**DynamoDB:** eventually consistent reads by default, strongly consistent reads at 2× cost, `TransactWriteItems` for up to 100 items.",
          "**Cassandra:** tunable per query: `QUORUM` writes + `QUORUM` reads (R + W > N) give read-your-writes; lightweight transactions (Paxos) are slow, so use them sparingly.",
        ],
      },
      {
        heading: "8. Polyglot persistence",
        paragraphs: [
          "Large systems use several stores, each for what it does best, connected by **CDC** or events. The cost is operational: more systems to run, and data that is only eventually consistent across them. Add a store only when it removes a real bottleneck.",
        ],
      },
    ],
    architecture: {
      caption:
        "A marketplace with polyglot persistence: transactional data in PostgreSQL, catalog documents in MongoDB, carts in DynamoDB, activity events in Cassandra, and everything flowing to a warehouse.",
      nodes: [
        { id: "client", kind: "mobile", label: "Marketplace App", x: 0, y: 280 },
        { id: "gw", kind: "gateway", x: 260, y: 280 },
        { id: "account", kind: "service", label: "Account Service", x: 520, y: 0 },
        { id: "catalog", kind: "service", label: "Catalog Service", x: 520, y: 140 },
        { id: "orders", kind: "service", label: "Order Service", x: 520, y: 280 },
        { id: "activity", kind: "service", label: "Activity Service", x: 520, y: 420 },
        { id: "pg", kind: "sql", label: "PostgreSQL", x: 780, y: 0 },
        { id: "mongo", kind: "nosql", label: "MongoDB (catalog)", x: 780, y: 135 },
        { id: "dynamo", kind: "nosql", label: "DynamoDB (carts)", x: 780, y: 275 },
        { id: "cassandra", kind: "nosql", label: "Cassandra (events)", x: 780, y: 415 },
        { id: "replica", kind: "sql", label: "PG Read Replica", x: 1040, y: 0 },
        { id: "warehouse", kind: "warehouse", label: "Data Warehouse", x: 1040, y: 280 },
      ],
      edges: [
        ["client", "gw"],
        ["gw", "account"],
        ["gw", "catalog"],
        ["gw", "orders"],
        ["gw", "activity"],
        ["account", "pg", "users, payments"],
        ["catalog", "mongo", "product docs"],
        ["orders", "dynamo", "cart by user_id"],
        ["orders", "pg", "orders (ACID)"],
        ["activity", "cassandra", "append events"],
        ["pg", "replica", "async replication"],
        ["pg", "warehouse", "CDC"],
        ["cassandra", "warehouse", "batch export"],
      ],
    },
    walkthrough: [
      { title: "Browse the catalog", detail: "The Catalog Service reads product documents from MongoDB by product_id; each document already contains variants, specs and images, so one read renders the page." },
      { title: "Add to cart", detail: "The Order Service writes the cart to DynamoDB under `PK = CART#user_id`. Carts are high-volume, key-addressed and tolerate eventual consistency." },
      { title: "Check out", detail: "Checkout converts the cart into an order in PostgreSQL inside one transaction: insert order, insert order lines, decrement stock with a `CHECK (stock >= 0)` constraint." },
      { title: "Record activity", detail: "Every view, search and click is appended to Cassandra partitioned by `(user_id, day)`, handling 100k+ writes/sec across the cluster." },
      { title: "Serve reads at scale", detail: "Order history and account pages read from the PostgreSQL replica, keeping the primary free for writes." },
      { title: "Analyse everything", detail: "CDC streams PostgreSQL changes and a nightly batch exports Cassandra partitions to the warehouse, where analysts join all sources." },
    ],
    cases: [
      { scenario: "Two buyers check out the last unit at the same time", handling: "PostgreSQL's row lock plus the `stock >= 0` constraint lets exactly one transaction succeed; the other gets a clear 'out of stock' error." },
      { scenario: "A user reads their order right after placing it", handling: "The replica may lag. Route that user's reads to the primary for a few seconds after a write (read-your-writes)." },
      { scenario: "A seller adds a new product attribute", handling: "MongoDB documents accept the new field without a migration; old documents simply lack it and the UI shows a default." },
      { scenario: "Black Friday cart traffic is 30× normal", handling: "DynamoDB on-demand mode scales partitions automatically; watch for a hot partition key and avoid keys like `CART#global`." },
      { scenario: "A Cassandra node goes down", handling: "With replication factor 3 and QUORUM consistency, reads and writes continue on the other 2 replicas; hinted handoff and repair resync it later." },
      { scenario: "Product needs a query not supported by the DynamoDB key design", handling: "Add a GSI for the new access pattern, or answer it from the warehouse if it's analytical. Avoid table scans in request paths." },
      { scenario: "Data across stores drifts apart", handling: "Treat PostgreSQL as the source of truth for money and orders; other stores are rebuilt from CDC or events, and a reconciliation job flags mismatches." },
    ],
    tradeoffs: [
      { option: "PostgreSQL everywhere", pros: "One system to operate; joins and transactions across all data", cons: "Write scale eventually requires sharding, which is manual and hard" },
      { option: "DynamoDB", pros: "Predictable single-digit ms latency at any scale, no servers", cons: "Queries must be designed up front; vendor lock-in; awkward ad-hoc queries" },
      { option: "Cassandra", pros: "Linear write scaling, multi-DC, no single leader", cons: "No joins, limited secondary indexes; data modelling is per query; heavy operations" },
      { option: "MongoDB", pros: "Flexible schema, natural nested documents", cons: "Easy to end up with inconsistent document shapes; relational queries get awkward" },
    ],
    interviewQuestions: [
      { question: "When would you pick NoSQL over PostgreSQL?", answer: "When a specific limit appears: write throughput beyond one primary, key-only access patterns at huge scale, or a need for multi-region active-active writes. Otherwise Postgres with replicas and caching is simpler." },
      { question: "How do you model a chat app's messages in Cassandra?", answer: "Partition by conversation_id (optionally bucketed by month to cap partition size) and cluster by a time-based message_id descending, so 'latest 50 messages' is one sequential read." },
      { question: "What does R + W > N mean?", answer: "With N replicas, if a write is acknowledged by W and a read queries R replicas, R + W > N guarantees the read overlaps at least one replica with the latest write." },
      { question: "How would you add a new query to a DynamoDB table?", answer: "Add a global secondary index keyed for that query, backfilled automatically. GSIs are eventually consistent and cost extra writes, so add only what you need." },
      { question: "Is MongoDB schemaless?", answer: "The database doesn't enforce one by default, but your application always has a schema. Use schema validation and versioned documents to keep shapes consistent." },
    ],
    keyTakeaways: [
      "List queries, volumes and consistency needs first; the database choice follows.",
      "PostgreSQL is the default for transactional, relational data.",
      "DynamoDB for key-addressed data at scale; Cassandra for massive append-heavy writes.",
      "NoSQL trades query flexibility for scale: design tables around queries.",
      "Polyglot persistence works when one store is the source of truth and others are derived.",
    ],
    challenges: [
      {
        id: "multi-region-orders",
        title: "Multi-region order placement",
        level: "Advanced",
        description: "Expand to Europe. EU users must place orders with < 100ms latency, and EU customer data must stay in the EU.",
        requirements: [
          "Decide where EU orders and users are written",
          "Explain how inventory stays correct across regions",
          "Show how global reporting still works",
        ],
        hints: ["Partition users by home region; each region has its own Postgres primary.", "Global inventory can be split into per-region allocations to avoid cross-region locks."],
      },
      {
        id: "product-reviews",
        title: "Product reviews and ratings",
        level: "Beginner",
        description: "Add reviews: users write a review per product, pages show the average rating and the 20 newest reviews, and a popular product can have 1M reviews.",
        requirements: [
          "Pick a store for reviews and justify it",
          "Show how the average rating is computed without scanning all reviews",
          "Prevent a user from reviewing the same product twice",
        ],
        hints: ["Store running `rating_sum` and `rating_count` on the product.", "A unique key on (product_id, user_id) enforces one review per user."],
      },
      {
        id: "sharding-postgres",
        title: "Shard the orders database",
        level: "Advanced",
        description: "Order writes have outgrown one PostgreSQL primary. Shard it without breaking 'my orders' or seller reports.",
        requirements: [
          "Choose a shard key and explain the trade-off",
          "Show the routing layer",
          "Explain how seller-level reports work across shards",
        ],
        hints: ["Shard by buyer_id for 'my orders'; serve seller views from a separate projection or the warehouse.", "Citus or Vitess can do routing for you."],
      },
    ],
  },

  // ---------------------------------------------------------------- Elasticsearch
  {
    id: "elasticsearch",
    category: "technologies",
    title: "Elasticsearch and Search",
    summary:
      "Full-text search over millions of products in tens of milliseconds. How inverted indexes, analyzers and relevance scoring work, and how to keep the index in sync with your primary database.",
    level: "Intermediate",
    minutes: 23,
    lesson: [
      {
        heading: "1. Why a database LIKE query isn't enough",
        paragraphs: [
          "`WHERE title LIKE '%running shoes%'` can't use a B-tree index, so it scans every row, ignores word order and typos, and can't rank results. Search needs **tokenization**, **relevance ranking**, **fuzzy matching** and **facets** (counts by brand, price range), and that is what a search engine is built for.",
        ],
      },
      {
        heading: "2. The inverted index",
        paragraphs: [
          "An inverted index maps each **term** to the list of documents containing it (a posting list), with positions and frequencies. A query for `running shoes` intersects two posting lists instead of scanning documents.",
        ],
        table: {
          headers: ["Term", "Posting list (doc IDs)"],
          rows: [
            ["run", "3, 8, 21, 42"],
            ["shoe", "8, 15, 42, 77"],
            ["trail", "21, 42"],
          ],
        },
        callout: {
          kind: "tip",
          text: "'running' and 'shoes' were stored as 'run' and 'shoe'. That's the analyzer's work, and why both queries and documents must use the same analyzer.",
        },
      },
      {
        heading: "3. Analyzers",
        bullets: [
          "**Character filters:** strip HTML, normalise characters.",
          "**Tokenizer:** split text into tokens (whitespace, standard, n-gram).",
          "**Token filters:** lowercase, remove stop words, stemming (`running → run`), synonyms (`tv ↔ television`), ASCII folding (`café → cafe`).",
          "Use **edge n-grams** on a separate field for search-as-you-type (`sne`, `snea`, `sneak` …).",
        ],
      },
      {
        heading: "4. Relevance and ranking",
        paragraphs: [
          "Elasticsearch scores matches with **BM25**: terms that are rare across the corpus and frequent in the document score higher, normalised by field length. Real products then blend in business signals: boost title matches over description, add popularity and in-stock boosts, and personalise.",
        ],
        code: {
          language: "json",
          content: `{
  "query": {
    "function_score": {
      "query": { "multi_match": { "query": "trail shoes", "fields": ["title^3", "brand^2", "description"], "fuzziness": "AUTO" } },
      "functions": [ { "field_value_factor": { "field": "sales_30d", "modifier": "log1p" } } ],
      "boost_mode": "multiply"
    }
  },
  "aggs": { "brands": { "terms": { "field": "brand.keyword" } } }
}`,
        },
      },
      {
        heading: "5. Cluster architecture: shards and replicas",
        paragraphs: [
          "An index is split into **primary shards** (each a Lucene index), each with **replica shards** on other nodes. A query is scattered to one copy of every shard and the results are merged, so more shards mean more parallelism but also more overhead per query.",
          "Rule of thumb: keep shards at **10–50 GB**. A 200 GB product index → about 6 primaries × 1 replica. Replicas add read throughput and fault tolerance.",
        ],
      },
      {
        heading: "6. Keeping the index in sync",
        paragraphs: [
          "Elasticsearch is **not the source of truth**: it isn't transactional, and it is **near-real-time** (new documents become searchable after a refresh, default 1 second). Write to your primary database, then propagate changes.",
        ],
        bullets: [
          "**Dual write from the app:** simple, but a failure between the two writes leaves them out of sync.",
          "**CDC:** Debezium reads the database WAL → Kafka → an indexer bulk-writes to Elasticsearch. Reliable, ordered per key, replayable.",
          "**Full reindex:** build a new index from scratch, then atomically switch an **alias** to it. Needed for mapping or analyzer changes.",
        ],
      },
      {
        heading: "7. Operational pitfalls",
        bullets: [
          "**Mapping explosions:** dynamic mapping of arbitrary user keys creates thousands of fields. Use explicit mappings.",
          "**Deep pagination:** `from: 10000` is expensive; use `search_after` cursors.",
          "**Heavy aggregations** on high-cardinality fields eat heap; precompute where possible.",
          "**Split brain** in old versions: use 3 dedicated master-eligible nodes.",
        ],
      },
    ],
    architecture: {
      caption:
        "Writes go to PostgreSQL and flow to Elasticsearch through CDC and Kafka. Searches hit Elasticsearch directly, with a query cache and click logging for relevance tuning.",
      nodes: [
        { id: "client", kind: "client", label: "Shopper", x: 0, y: 140 },
        { id: "gw", kind: "gateway", x: 260, y: 140 },
        { id: "product", kind: "service", label: "Product Service", x: 520, y: 0 },
        { id: "pg", kind: "sql", label: "PostgreSQL", x: 780, y: -5 },
        { id: "cdc", kind: "stream", label: "Debezium CDC", x: 1040, y: 0 },
        { id: "kafka", kind: "queue", label: "Kafka: product-changes", x: 1045, y: 140 },
        { id: "indexer", kind: "worker", label: "Indexer", x: 1055, y: 280 },
        { id: "es", kind: "search", label: "Elasticsearch", x: 780, y: 280 },
        { id: "search", kind: "service", label: "Search Service", x: 520, y: 280 },
        { id: "cache", kind: "cache", label: "Query Cache", x: 520, y: 420 },
        { id: "logs", kind: "queue", label: "Query & Click Logs", x: 255, y: 420 },
        { id: "analytics", kind: "warehouse", label: "Relevance Analytics", x: 255, y: 560 },
        { id: "reindex", kind: "scheduler", label: "Reindex Job", x: 775, y: 560 },
      ],
      edges: [
        ["client", "gw"],
        ["gw", "product", "writes"],
        ["product", "pg"],
        ["pg", "cdc", "WAL"],
        ["cdc", "kafka"],
        ["kafka", "indexer"],
        ["indexer", "es", "bulk index"],
        ["gw", "search", "GET /search"],
        ["search", "es", "query DSL"],
        ["search", "cache", "hot queries"],
        ["search", "logs", "query + clicks"],
        ["logs", "analytics"],
        ["reindex", "es", "alias swap"],
      ],
    },
    walkthrough: [
      { title: "Seller updates a product", detail: "The Product Service updates the row in PostgreSQL inside a normal transaction. Search is not involved in the write path." },
      { title: "Capture the change", detail: "Debezium reads the change from the WAL and publishes it to `product-changes`, keyed by product_id so updates to one product stay in order." },
      { title: "Index in bulk", detail: "The indexer batches changes (e.g. 500 docs or 1 second) and calls the `_bulk` API, using the DB row version as an external version so stale updates are ignored." },
      { title: "Searchable in ~1–2 seconds", detail: "After the next refresh the change is visible. End-to-end lag from DB commit to search is typically under 2 seconds." },
      { title: "Shopper searches", detail: "The Search Service checks the query cache for popular queries (`shoes`, `iphone`), otherwise builds a `function_score` query with filters and facets." },
      { title: "Scatter-gather", detail: "Elasticsearch fans the query out to each shard, gathers the top results, fetches the documents and returns them with facet counts." },
      { title: "Learn from clicks", detail: "Queries and clicks are logged and analysed to tune boosts, synonyms and zero-result queries. Mapping changes ship via a reindex and alias swap." },
    ],
    cases: [
      { scenario: "The indexer is down for 30 minutes", handling: "Changes accumulate in Kafka. When it restarts it resumes from its committed offset; search is stale but nothing is lost." },
      { scenario: "Two updates to one product arrive out of order", handling: "Keying by product_id keeps order in Kafka, and external versioning makes Elasticsearch reject an older version." },
      { scenario: "An analyzer or mapping must change", handling: "Mappings can't be changed in place. Build `products_v2` from the DB (or replay Kafka), dual-index during catch-up, then switch the `products` alias atomically." },
      { scenario: "A query returns zero results", handling: "Fall back to fuzzy matching or relaxed filters, and log the query; zero-result queries drive synonym additions." },
      { scenario: "A node fails", handling: "Replica shards on other nodes are promoted to primary and new replicas rebuild in the background; with 1 replica the cluster tolerates one node loss." },
      { scenario: "A product is deleted or goes out of stock", handling: "The CDC event triggers a delete or an `in_stock: false` update; queries filter on `in_stock` so it disappears within seconds." },
      { scenario: "Search traffic spikes 10×", handling: "Add replicas for read throughput and lean on the query cache; avoid adding primaries mid-spike (that requires reindexing)." },
    ],
    tradeoffs: [
      { option: "Elasticsearch vs Postgres full-text", pros: "ES: relevance tuning, facets, fuzzy, horizontal scale", cons: "Another cluster to run and keep in sync; Postgres FTS is enough for small catalogs" },
      { option: "CDC vs dual writes", pros: "CDC: no lost updates, ordered, replayable", cons: "Needs Kafka and Debezium; adds a second or two of lag" },
      { option: "More shards", pros: "Parallel queries, bigger indexes", cons: "Each query fans out to more shards; too many small shards waste heap" },
      { option: "Short refresh interval", pros: "Changes visible sooner", cons: "More segment merges and lower indexing throughput; 30s is common for bulk loads" },
    ],
    interviewQuestions: [
      { question: "How does an inverted index make search fast?", answer: "It precomputes term → document lists, so a query looks up a few terms and intersects their posting lists instead of scanning every document." },
      { question: "Why not use Elasticsearch as the primary database?", answer: "It lacks transactions and strong consistency, is near-real-time, and some operations (mapping changes) require reindexing. Keep the source of truth in a database and treat the index as derived." },
      { question: "How do you keep the index in sync with the database?", answer: "CDC from the database log into Kafka, an idempotent indexer with external versioning, and periodic full reindexes behind an alias." },
      { question: "How would you implement autocomplete?", answer: "An edge n-gram analyzed field or the completion suggester, with popularity boosts and a small per-prefix cache for the most common prefixes." },
      { question: "How do you change a field's analyzer without downtime?", answer: "Create a new index with the new mapping, backfill it while dual-writing, then atomically move the read alias and delete the old index." },
    ],
    keyTakeaways: [
      "Inverted index + analyzers are what make full-text search fast and forgiving.",
      "Relevance = BM25 text score blended with business signals.",
      "Elasticsearch is a derived, near-real-time index, not a source of truth.",
      "Sync via CDC → Kafka → idempotent indexer; reindex with alias swaps.",
      "Size shards at 10–50 GB; add replicas for read throughput.",
    ],
    challenges: [
      {
        id: "autocomplete",
        title: "Search-as-you-type autocomplete",
        level: "Intermediate",
        description: "Show suggestions after each keystroke within 50ms, ranked by popularity, for a 5M-product catalog.",
        requirements: [
          "Choose the index structure for prefixes",
          "Rank suggestions by popularity from the click logs",
          "Keep latency under 50ms at 20k requests/sec",
        ],
        hints: ["Edge n-grams or the completion suggester.", "Cache the top suggestions for the 10k most common prefixes."],
      },
      {
        id: "personalised-ranking",
        title: "Personalised ranking",
        level: "Advanced",
        description: "Rank results using each shopper's preferred brands and price range, without making queries slow.",
        requirements: [
          "Where user preference profiles are computed and stored",
          "How the Search Service injects them into the query",
          "An A/B test to prove the ranking change helps",
        ],
        hints: ["Precompute profiles offline from click logs; store them in a key-value store.", "Use a rescore phase on only the top 200 hits."],
      },
      {
        id: "multi-language",
        title: "Multi-language catalog",
        level: "Intermediate",
        description: "The catalog launches in English, German and Japanese. Each language needs proper tokenization and stemming.",
        requirements: [
          "Choose between one index with per-language fields or one index per language",
          "Pick analyzers per language",
          "Route queries to the right fields",
        ],
        hints: ["Japanese needs a morphological analyzer (kuromoji); German benefits from decompounding.", "Per-language fields (`title.en`, `title.de`) keep one document per product."],
      },
    ],
  },

  // ---------------------------------------------------------------- CDN & Object Storage
  {
    id: "cdn-object-storage",
    category: "technologies",
    title: "CDN and Object Storage",
    summary:
      "Store photos and videos in S3 for pennies, let clients upload directly with presigned URLs, process files asynchronously, and serve them worldwide from a CDN with signed URLs and smart invalidation.",
    level: "Beginner",
    minutes: 21,
    lesson: [
      {
        heading: "1. Object storage basics",
        paragraphs: [
          "Object storage (S3, GCS, Azure Blob) stores **immutable blobs** addressed by bucket + key, with metadata. It scales to exabytes, is designed for **11 nines of durability** (copies across availability zones), and costs about $0.023 per GB-month for standard storage, far cheaper than database or block storage.",
          "Store the **file** in object storage and only the **metadata** (owner, key, size, status) in your database. Never put large blobs in a relational DB.",
        ],
        table: {
          headers: ["Storage class", "Typical use", "Trade-off"],
          rows: [
            ["Standard", "Hot content: new uploads, popular media", "Highest storage price, no retrieval fee"],
            ["Infrequent Access", "Older media viewed rarely", "~45% cheaper, per-GB retrieval fee"],
            ["Glacier / Archive", "Originals kept for compliance", "Very cheap; retrieval takes minutes to hours"],
          ],
        },
      },
      {
        heading: "2. Uploads: presigned URLs",
        paragraphs: [
          "Proxying a 2 GB video through your app servers ties up bandwidth and memory. Instead, the client asks your API for a **presigned URL**: a URL signed with your credentials that allows exactly one operation (PUT to one key) for a short time. The client uploads straight to S3.",
        ],
        code: {
          language: "http",
          content: `POST /uploads  { "fileName": "trip.mp4", "size": 1843200000, "contentType": "video/mp4" }
201 → { "uploadId": "u_9f2", "key": "raw/u42/u_9f2.mp4",
        "url": "https://bucket.s3.amazonaws.com/raw/u42/u_9f2.mp4?X-Amz-Signature=...&X-Amz-Expires=900" }

PUT <url>   (client → S3 directly, body = file bytes)`,
        },
        callout: {
          kind: "tip",
          text: "Validate size and content type when issuing the URL, and include them in the signature conditions so the client can't upload something else.",
        },
      },
      {
        heading: "3. Large files: multipart and resumable uploads",
        bullets: [
          "Split the file into parts (5 MB–5 GB each, up to 10,000 parts); upload parts **in parallel** with separate presigned URLs.",
          "A failed part is retried alone; the client can resume after a network drop by listing uploaded parts.",
          "Call `CompleteMultipartUpload` at the end; use a lifecycle rule to abort incomplete uploads after 7 days.",
        ],
      },
      {
        heading: "4. Asynchronous processing",
        paragraphs: [
          "S3 emits an **ObjectCreated** event when an upload completes. Route it to a queue; workers generate thumbnails, transcode video into multiple resolutions (HLS/DASH), strip EXIF location data and scan for malware. Workers write outputs to a separate `processed/` prefix or bucket and mark the metadata `status = ready`.",
        ],
      },
      {
        heading: "5. How a CDN works",
        paragraphs: [
          "A CDN has hundreds of **edge locations (PoPs)**. A user's request goes to the nearest PoP; on a cache **hit** it is served in ~10–30ms; on a **miss** the PoP fetches from the **origin** (S3), caches it and serves it. An optional **origin shield** (a regional mid-tier cache) collapses misses so S3 sees one request per object per region.",
          "Caching is controlled by headers: `Cache-Control: public, max-age=31536000, immutable` for content-addressed files; shorter TTLs for things that change.",
        ],
      },
      {
        heading: "6. Invalidation and versioned URLs",
        bullets: [
          "**Purge / invalidation API:** remove a path from all edges. Takes seconds to minutes and may cost per path, so it's fine for rare corrections.",
          "**Versioned (content-hashed) URLs:** `avatar/u42.9f3a1c.jpg`. A new file gets a new URL, so you never need to purge and can cache forever. This is the preferred approach.",
        ],
      },
      {
        heading: "7. Protecting private content",
        paragraphs: [
          "Make the bucket private and let only the CDN read it (origin access control). For paid or private media, issue **signed URLs or signed cookies** from your API with a short expiry (e.g. 1 hour); the CDN validates the signature at the edge without calling your servers.",
        ],
      },
    ],
    architecture: {
      caption:
        "Clients upload directly to S3 using presigned URLs; S3 events trigger processing workers; processed media is served through the CDN from a private bucket.",
      nodes: [
        { id: "client", kind: "mobile", label: "Mobile / Web", x: 0, y: 280 },
        { id: "api", kind: "service", label: "Upload API", x: 260, y: 140 },
        { id: "metadb", kind: "sql", label: "Media Metadata DB", x: 520, y: 0 },
        { id: "lifecycle", kind: "scheduler", label: "Lifecycle Rules", x: 780, y: 0 },
        { id: "raw", kind: "storage", label: "S3: raw uploads", x: 520, y: 280 },
        { id: "events", kind: "queue", label: "Upload Events", x: 780, y: 280 },
        { id: "processor", kind: "worker", label: "Media Processor", x: 1040, y: 280 },
        { id: "processed", kind: "storage", label: "S3: processed", x: 1030, y: 420 },
        { id: "cdn", kind: "cdn", label: "CDN Edge", x: 260, y: 560 },
        { id: "purge", kind: "worker", label: "Purge Service", x: 780, y: 560 },
      ],
      edges: [
        ["client", "api", "POST /uploads"],
        ["api", "metadb", "status=uploading"],
        ["client", "raw", "PUT presigned URL"],
        ["raw", "events", "ObjectCreated"],
        ["events", "processor"],
        ["processor", "processed", "thumbnails, HLS"],
        ["processor", "metadb", "status=ready"],
        ["client", "cdn", "GET signed URL"],
        ["cdn", "processed", "origin fetch"],
        ["processor", "purge", "on replace"],
        ["purge", "cdn", "invalidate"],
        ["lifecycle", "raw", "expire after 7d"],
      ],
    },
    walkthrough: [
      { title: "Request an upload", detail: "The client calls `POST /uploads` with file name, size and type. The API validates them, creates a metadata row with `status = uploading`, and returns presigned part URLs valid for 15 minutes." },
      { title: "Upload directly", detail: "The client uploads parts in parallel straight to the raw bucket, retrying failed parts individually, then completes the multipart upload." },
      { title: "Trigger processing", detail: "S3 emits `ObjectCreated` to the Upload Events queue. A media processor picks it up, scans it, generates thumbnails and transcodes video to 240p–1080p HLS segments." },
      { title: "Publish", detail: "Outputs land in the processed bucket under content-hashed keys, and the metadata row becomes `status = ready` with the new URLs." },
      { title: "Serve via CDN", detail: "Viewers request a signed CDN URL. The nearest edge serves cached segments; on a miss it fetches from the private processed bucket through an origin shield." },
      { title: "Replace and clean up", detail: "If a user replaces their avatar, the new file gets a new hashed URL and the old path is purged. Lifecycle rules expire raw originals after 7 days and move old media to cheaper storage." },
    ],
    cases: [
      { scenario: "Network drops at 80% of a 2 GB upload", handling: "Multipart upload: the client lists completed parts and uploads only the missing ones. Incomplete uploads are aborted by a lifecycle rule after 7 days." },
      { scenario: "Client never completes the upload", handling: "The metadata row stays `uploading`; a cleanup job marks it failed after 24 hours and lifecycle rules delete orphaned parts." },
      { scenario: "Someone shares a private video's URL", handling: "Signed URLs expire after an hour and can be bound to a path prefix; the CDN rejects expired signatures at the edge." },
      { scenario: "A file goes viral", handling: "The CDN serves it from edge caches, and the origin shield ensures S3 sees roughly one request per region instead of millions." },
      { scenario: "The processing worker crashes mid-transcode", handling: "The queue message becomes visible again after its visibility timeout and another worker retries; outputs are written idempotently under deterministic keys." },
      { scenario: "An uploaded file is malware or the wrong type", handling: "The processor scans and checks magic bytes, not just the extension; bad files are quarantined and the metadata status becomes `rejected`." },
      { scenario: "A user deletes a photo", handling: "Delete the metadata, delete the objects, and purge the CDN path. With hashed URLs, unreferenced cached copies are unreachable even before the purge completes." },
    ],
    tradeoffs: [
      { option: "Presigned direct upload vs proxy through API", pros: "Presigned: no app bandwidth, scales infinitely", cons: "Validation happens after upload; you must handle orphaned files" },
      { option: "Versioned URLs vs CDN purges", pros: "Versioned: cache forever, instant updates, no purge cost", cons: "Clients must fetch new URLs from metadata; old URLs keep working until expiry" },
      { option: "Signed URLs vs public objects", pros: "Signed: access control at the edge, expiring links", cons: "URLs must be generated per request; harder to cache in browsers across users" },
      { option: "Single CDN vs multi-CDN", pros: "Multi-CDN: resilience to one provider's outage, better regional performance", cons: "More configuration, split cache hit rates, harder debugging" },
    ],
    interviewQuestions: [
      { question: "Why shouldn't files go through your application servers?", answer: "Large uploads consume bandwidth, memory and connection slots on servers that should handle API traffic. Presigned URLs let clients talk to S3 directly, which scales without your servers." },
      { question: "How do you update an image that's cached on the CDN for a year?", answer: "Give the new version a new URL (content hash in the file name) and update the metadata. No purge needed; the old URL simply stops being referenced." },
      { question: "How would you protect paid video content?", answer: "Private bucket readable only by the CDN, short-lived signed URLs or cookies issued after an entitlement check, and optionally DRM encryption of segments." },
      { question: "What is an origin shield?", answer: "A regional caching layer between edge PoPs and the origin. Misses from many edges are collapsed into one origin request, protecting S3 and improving hit rates." },
      { question: "How do you handle uploads of 10 GB files?", answer: "Multipart upload with parallel parts and per-part retries, resumable from the client, completed with CompleteMultipartUpload, with lifecycle rules for abandoned uploads." },
    ],
    keyTakeaways: [
      "Files go in object storage; the database stores metadata and status.",
      "Presigned (multipart) URLs let clients upload directly and resume.",
      "Process media asynchronously from storage events through a queue.",
      "Use content-hashed URLs so you can cache forever and rarely purge.",
      "Keep buckets private; use signed URLs at the CDN for protected content.",
    ],
    challenges: [
      {
        id: "image-resizing",
        title: "On-the-fly image resizing",
        level: "Intermediate",
        description: "Clients need images at arbitrary sizes (`?w=320`, `?w=1080`) without pre-generating every variant.",
        requirements: [
          "An image resizing service behind the CDN",
          "Cache each variant at the edge",
          "Prevent abuse via unlimited size combinations",
        ],
        hints: ["Allow a fixed set of widths, or sign the transformation parameters.", "CDN cache key includes the width parameter."],
      },
      {
        id: "paid-video",
        title: "Paid video with entitlement checks",
        level: "Advanced",
        description: "Turn the media platform into a course platform: only buyers can watch, links can't be shared, and videos stream adaptively.",
        requirements: [
          "Entitlement check before issuing playback credentials",
          "Signed cookies scoped to the course's HLS path",
          "Show how expired sessions are handled mid-video",
        ],
        hints: ["Signed cookies cover all segments under a path, unlike per-file signed URLs.", "Refresh cookies from the player before they expire."],
      },
      {
        id: "storage-costs",
        title: "Cut storage costs by 60%",
        level: "Beginner",
        description: "Storage bills are growing 10% a month. Most media older than 90 days is rarely viewed.",
        requirements: [
          "Lifecycle rules to move data between storage classes",
          "Decide what to keep: originals, renditions, or both",
          "Handle a rare request for archived media",
        ],
        hints: ["Infrequent Access after 30 days, Glacier for originals after 180.", "Renditions can be regenerated from originals on demand."],
      },
      {
        id: "geo-uploads",
        title: "Fast uploads from every continent",
        level: "Intermediate",
        description: "Users in Asia and South America see slow uploads to a US bucket. Improve upload speed without running buckets everywhere.",
        requirements: [
          "Route uploads through the nearest edge",
          "Decide whether to replicate buckets regionally",
          "Keep processing and metadata consistent",
        ],
        hints: ["S3 Transfer Acceleration uploads via CloudFront edges.", "Alternatively, regional raw buckets with replication into the processing region."],
      },
    ],
  },
];
