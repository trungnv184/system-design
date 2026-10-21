import type { Topic } from "./types";

export const conceptTopics2: Topic[] = [
  {
    id: "consistent-hashing",
    category: "concepts",
    title: "Consistent Hashing",
    summary:
      "Spread keys across a changing set of servers so that adding or removing a node moves only about 1/N of the data instead of nearly all of it.",
    level: "Intermediate",
    minutes: 20,
    lesson: [
      {
        heading: "1. The problem with hash(key) % N",
        paragraphs: [
          "The naive way to pick a server for a key is `server = hash(key) % N`. It distributes keys evenly, and it works perfectly as long as N never changes.",
          "But N always changes: nodes crash, you scale up for a sale, you replace hardware. When N goes from 4 to 5, a key stays on the same server only if `hash % 4 == hash % 5`, which is true for roughly 1 in 5 keys. **About 80% of keys move.** For a cache, that is equivalent to flushing it: the database suddenly receives almost every read.",
        ],
        table: {
          headers: ["Change", "Keys that move with % N", "Keys that move with consistent hashing"],
          rows: [
            ["4 → 5 nodes", "~80%", "~20% (1/5)"],
            ["10 → 11 nodes", "~91%", "~9% (1/11)"],
            ["100 → 99 nodes (one fails)", "~99%", "~1% (only the failed node's keys)"],
          ],
        },
      },
      {
        heading: "2. The hash ring",
        paragraphs: [
          "Map both servers and keys onto the same circular hash space, for example 0 to 2³² − 1. Each server is placed at `hash(server_id)`. A key belongs to the **first server found walking clockwise** from `hash(key)`.",
          "When a server joins, it takes over only the arc between itself and its counter-clockwise neighbour. When a server leaves, only its arc moves to the next server clockwise. Every other key stays exactly where it was.",
        ],
        code: {
          language: "python",
          content: `import bisect, hashlib

def h(s): return int(hashlib.md5(s.encode()).hexdigest(), 16) % 2**32

class Ring:
    def __init__(self, nodes, vnodes=150):
        self.points = sorted((h(f"{n}#{i}"), n) for n in nodes for i in range(vnodes))
        self.hashes = [p for p, _ in self.points]

    def node_for(self, key):
        i = bisect.bisect(self.hashes, h(key)) % len(self.points)
        return self.points[i][1]`,
        },
      },
      {
        heading: "3. Virtual nodes fix uneven load",
        paragraphs: [
          "With only one point per server, the arcs are random lengths. With 4 servers, one can easily own 40% of the ring while another owns 10%. And when a node dies, its whole arc lands on a **single** neighbour, which may then overload too.",
          "The fix is **virtual nodes (vnodes)**: place each physical server at 100–200 points on the ring (`hash(\"cacheA#0\")`, `hash(\"cacheA#1\")`, …). Load evens out statistically, and a failed server's keys scatter across all remaining servers instead of one.",
        ],
        bullets: [
          "**Weighted capacity:** a server with twice the RAM gets twice the vnodes.",
          "**Lookup cost:** binary search over N × V points, O(log(N·V)), which is microseconds even for 100k points.",
          "**Memory:** 100 servers × 150 vnodes = 15,000 entries; trivial to keep in every client.",
        ],
        callout: {
          kind: "tip",
          text: "In an interview, say \"consistent hashing with virtual nodes\" as one phrase. Plain consistent hashing without vnodes has a real load-skew problem that interviewers like to probe.",
        },
      },
      {
        heading: "4. Who holds the ring? Membership and discovery",
        paragraphs: [
          "Every client must agree on the same ring, or the same key goes to different servers. Two common approaches:",
        ],
        bullets: [
          "**Central coordinator:** the membership list lives in etcd/ZooKeeper. Clients watch it and rebuild their ring when it changes. Simple and strongly consistent (used by many cache client libraries).",
          "**Gossip:** nodes exchange membership with random peers every second until everyone converges (Cassandra, DynamoDB's original Dynamo design). No single point of failure, but views may briefly disagree.",
          "**Proxy:** a router tier (twemproxy, Envoy, mcrouter) owns the ring so application clients stay dumb.",
        ],
      },
      {
        heading: "5. Replication on the ring",
        paragraphs: [
          "Consistent hashing also gives a natural replica placement: store a key on its owner **plus the next R − 1 distinct physical servers** clockwise. This is the \"preference list\" in Dynamo-style databases. When you skip vnodes that belong to a server already chosen, the replicas land on different machines (and, with rack-aware placement, different racks).",
        ],
      },
      {
        heading: "6. Rebalancing in practice",
        bullets: [
          "**Adding a node:** it announces itself; clients start routing its arcs to it. For a cache, those keys simply miss once and refill. For a database, data must be **streamed** from the old owners before the new node serves reads.",
          "**Removing a node gracefully:** drain it by handing its arcs to neighbours first, then remove it from membership.",
          "**Failure:** health checks remove a dead node; its keys go to the next nodes clockwise. With vnodes the extra load is spread evenly across everyone.",
        ],
        callout: {
          kind: "warning",
          text: "Flapping nodes (down, up, down) cause repeated rebalancing. Require several missed heartbeats before removal and a cool-down before re-adding.",
        },
      },
      {
        heading: "7. Where you see it",
        table: {
          headers: ["System", "How it uses consistent hashing"],
          rows: [
            ["Memcached / Redis client libraries", "Ketama hashing picks the cache node for each key"],
            ["Cassandra, DynamoDB, Riak", "Partition data and pick replica sets on a token ring"],
            ["Load balancers (Envoy, Nginx, HAProxy)", "Ring hash / Maglev to send the same user to the same backend"],
            ["CDNs", "Choose which edge server inside a PoP caches a URL"],
          ],
        },
        paragraphs: [
          "Alternatives worth naming: **rendezvous (highest-random-weight) hashing** gives similar guarantees with no ring, and **Jump Consistent Hash** is tiny and fast but only supports adding/removing nodes at the end of a numbered list.",
        ],
      },
    ],
    architecture: {
      caption:
        "A distributed cache tier. The API's client library holds the hash ring (with virtual nodes), built from membership stored in etcd. A health checker updates membership; the database is only hit on cache misses.",
      nodes: [
        { id: "client", kind: "client", label: "App Clients", x: 0, y: 280 },
        { id: "lb", kind: "lb", x: 260, y: 265 },
        { id: "api", kind: "service", label: "API (ring client lib)", x: 520, y: 280 },
        { id: "etcd", kind: "service", label: "Membership (etcd)", x: 520, y: 0 },
        { id: "n0", kind: "cache", label: "Cache Node A", x: 780, y: 0 },
        { id: "n1", kind: "cache", label: "Cache Node B", x: 780, y: 140 },
        { id: "n2", kind: "cache", label: "Cache Node C", x: 780, y: 280 },
        { id: "n3", kind: "cache", label: "Cache Node D", x: 780, y: 420 },
        { id: "n4", kind: "cache", label: "Node E (joining)", x: 780, y: 560 },
        { id: "db", kind: "sql", label: "Source DB", x: 520, y: 420 },
        { id: "health", kind: "monitoring", label: "Health Checker", x: 1040, y: 140 },
      ],
      edges: [
        ["client", "lb"],
        ["lb", "api"],
        ["api", "etcd", "watch ring"],
        ["api", "n0"],
        ["api", "n1"],
        ["api", "n2", "hash(key) → node"],
        ["api", "n3"],
        ["api", "n4", "after rebalance"],
        ["api", "db", "on miss"],
        ["health", "n1", "heartbeat"],
        ["health", "n2", "heartbeat"],
        ["health", "etcd", "update members"],
      ],
    },
    walkthrough: [
      { title: "Build the ring", detail: "On startup each API instance reads the member list from etcd and places every cache node at 150 virtual points on a 2³² ring, sorted for binary search." },
      { title: "Route a read", detail: "For `GET user:42`, the client library hashes the key, binary-searches the ring for the next point clockwise, and sends the request to that node (say Cache Node C)." },
      { title: "Miss and refill", detail: "If the node doesn't have the key, the API reads the source DB and writes the value back to the same node with a TTL." },
      { title: "Node failure", detail: "The health checker misses 3 heartbeats from Node B and removes it from etcd. Every API instance gets a watch event and rebuilds its ring within a second." },
      { title: "Keys redistribute", detail: "Only Node B's arcs move. Because B had 150 scattered vnodes, its keys spread across A, C and D roughly equally instead of all landing on one neighbour." },
      { title: "Scale out", detail: "Node E registers in etcd. It takes over about 1/5 of the key space from all existing nodes; those keys miss once and refill. The other ~80% of keys keep hitting." },
    ],
    cases: [
      { scenario: "A cache node dies suddenly", handling: "Its keys (~1/N) become misses and are served from the DB, then refilled on surviving nodes. Size the DB to absorb a 1/N miss spike, and use vnodes so no single survivor takes all the load." },
      { scenario: "Clients have different views of the ring", handling: "During propagation a key can be written to the old owner and read from the new one. For caches this only causes extra misses; for databases use versioned membership (epochs) and read-repair." },
      { scenario: "One key is extremely hot", handling: "Consistent hashing balances keys, not traffic. Detect hot keys and replicate them to several nodes (key#1..key#k picked randomly on read) or add an in-process cache." },
      { scenario: "Servers have different capacities", handling: "Give each server vnodes proportional to its capacity (e.g. 300 for a 64 GB node, 150 for 32 GB)." },
      { scenario: "A node is flapping", handling: "Require several failed heartbeats before removal and a cool-down before rejoining, otherwise data churns back and forth." },
      { scenario: "Adding a node to a database (not a cache)", handling: "The new node must stream its arcs' data from current owners before it serves reads; until then, reads for those ranges still go to the old owners." },
      { scenario: "Hash function choice", handling: "Use a fast, well-distributed non-cryptographic hash (MurmurHash3, xxHash). Never use language-default hashes that are randomized per process." },
    ],
    tradeoffs: [
      { option: "hash(key) % N", pros: "Trivial; perfectly even with a fixed N", cons: "~(N−1)/N of keys move on any change; unusable for elastic clusters" },
      { option: "Ring without vnodes", pros: "Minimal movement on change; simple", cons: "Uneven arcs; a failed node's load all goes to one neighbour" },
      { option: "Ring with vnodes", pros: "Even load, weighted capacity, failure load spread out", cons: "Larger routing table; slightly more complex rebalancing" },
      { option: "Rendezvous hashing", pros: "No ring structure; minimal movement; easy weights", cons: "O(N) work per lookup (fine for tens of nodes, not thousands)" },
    ],
    interviewQuestions: [
      { question: "Why not just use hash(key) % N for a cache cluster?", answer: "Changing N remaps about (N−1)/N of keys, which empties the cache and sends almost all reads to the database at once. Consistent hashing moves only about 1/N of keys." },
      { question: "What problem do virtual nodes solve?", answer: "With one point per server, arc sizes are random so load is uneven, and a failed node's whole arc goes to one neighbour. Many vnodes per server even out ownership and scatter a failed node's keys across all survivors." },
      { question: "How do all clients agree on the ring?", answer: "Either a coordination service (etcd/ZooKeeper) that clients watch, gossip between nodes, or a proxy tier that owns routing. The key point is that membership changes must propagate quickly and consistently." },
      { question: "Does consistent hashing solve hot keys?", answer: "No. It balances the number of keys per node, not requests per key. Hot keys need replication across nodes, local caching, or key splitting." },
      { question: "How does it help with replication?", answer: "Store each key on its owner plus the next R−1 distinct physical nodes clockwise. That gives a deterministic replica set that changes minimally as nodes come and go." },
    ],
    keyTakeaways: [
      "Modulo hashing remaps almost everything when N changes; consistent hashing remaps ~1/N.",
      "Always pair it with virtual nodes for even load and graceful failure.",
      "Membership (who is on the ring) needs its own consistent source of truth.",
      "It balances keys, not traffic: hot keys need separate handling.",
      "The same ring gives a natural replica placement for Dynamo-style databases.",
    ],
    challenges: [
      {
        id: "replication-factor",
        title: "Replicate every key 3 times",
        level: "Intermediate",
        description: "Turn the cache tier into a durable key-value store: each key must live on 3 different physical nodes so one node loss never loses data.",
        requirements: [
          "Place replicas on the next 2 distinct physical nodes clockwise",
          "Define read/write quorums (e.g. N=3, W=2, R=2)",
          "Show how a recovered node catches up (hinted handoff or read repair)",
        ],
        hints: ["Skip vnodes that map to a physical node already in the replica set.", "W + R > N gives you read-your-latest-write behaviour."],
      },
      {
        id: "hot-key-protection",
        title: "Hot key protection",
        level: "Intermediate",
        description: "A celebrity's profile key receives 200k reads/sec, more than one cache node can serve. Keep consistent hashing but stop that key from melting its node.",
        requirements: [
          "Detect hot keys automatically (sampling or a top-K sketch)",
          "Spread a hot key across several nodes or a local in-process cache",
          "Explain how invalidation reaches every copy",
        ],
        hints: ["Read from key#rand(1..k), write to all k copies.", "Count-Min Sketch can estimate per-key frequency cheaply."],
      },
      {
        id: "rack-aware",
        title: "Rack- and zone-aware placement",
        level: "Advanced",
        description: "The cluster now spans 3 availability zones. A whole zone can fail, and replicas of a key must never share a zone.",
        requirements: [
          "Tag each node with its zone in membership",
          "Replica selection walks the ring until it finds nodes in distinct zones",
          "Describe what happens to traffic and data when one zone goes down",
        ],
        hints: ["Cassandra's NetworkTopologyStrategy does exactly this.", "Keep vnode counts balanced per zone, not just per node."],
      },
      {
        id: "router-tier",
        title: "Move routing into a proxy tier",
        level: "Beginner",
        description: "Many teams in different languages use the cache, and keeping every client library's ring in sync is painful. Introduce a routing proxy.",
        requirements: [
          "Add a stateless proxy tier between API and cache nodes",
          "Only the proxies watch membership",
          "Discuss the added latency and how to keep the proxy tier highly available",
        ],
        hints: ["mcrouter and twemproxy are real examples.", "Run proxies as a sidecar to avoid an extra network hop."],
      },
    ],
  },
  {
    id: "database-indexing",
    category: "concepts",
    title: "Database Indexing",
    summary:
      "Indexes turn full table scans into logarithmic lookups. Learn how B-trees, composite and covering indexes work, what they cost on writes, and how to choose them from real query patterns.",
    level: "Beginner",
    minutes: 20,
    lesson: [
      {
        heading: "1. Why indexes matter",
        paragraphs: [
          "Without an index, `SELECT * FROM orders WHERE user_id = 42` reads every row. On 500M rows that is minutes of disk I/O. With a B-tree index on `user_id`, the database walks a tree about 4 levels deep and reads only the matching rows: **milliseconds**.",
          "An index is a separate, sorted data structure that maps column values to row locations. It is a classic trade: you pay extra storage and slower writes to get much faster reads.",
        ],
        table: {
          headers: ["Rows", "Full scan (pages read)", "B-tree lookup (levels)"],
          rows: [
            ["1 million", "~10,000", "3"],
            ["100 million", "~1,000,000", "4"],
            ["10 billion", "~100,000,000", "5"],
          ],
        },
      },
      {
        heading: "2. Index types",
        bullets: [
          "**B-tree / B+tree:** the default in PostgreSQL and MySQL. Sorted, so it supports equality, ranges (`>`, `BETWEEN`), prefix `LIKE 'abc%'`, and `ORDER BY` without sorting.",
          "**Hash index:** equality only, slightly faster for exact lookups, useless for ranges.",
          "**LSM-tree:** write-optimized structure used by Cassandra, RocksDB, ScyllaDB. Writes are appended and compacted in the background; reads may check several files (bloom filters help).",
          "**Inverted index:** maps words to documents; powers full-text search (Elasticsearch, Postgres GIN).",
          "**Geospatial (R-tree, GiST, geohash):** finds points within a radius or bounding box.",
        ],
      },
      {
        heading: "3. Composite indexes and the leftmost-prefix rule",
        paragraphs: [
          "A composite index on `(user_id, created_at)` is sorted by `user_id` first, then by `created_at` within each user. It can serve queries that filter on a **leftmost prefix** of its columns.",
        ],
        table: {
          headers: ["Query", "Uses (user_id, created_at)?"],
          rows: [
            ["WHERE user_id = 42", "Yes"],
            ["WHERE user_id = 42 AND created_at > '2026-01-01'", "Yes, fully"],
            ["WHERE user_id = 42 ORDER BY created_at DESC LIMIT 20", "Yes, no sort needed"],
            ["WHERE created_at > '2026-01-01'", "No (skips the leading column)"],
          ],
        },
        callout: {
          kind: "tip",
          text: "Column order rule of thumb: equality columns first, then the range or sort column. Put the most selective equality column first when there are several.",
        },
      },
      {
        heading: "4. Covering indexes and selectivity",
        paragraphs: [
          "If an index contains every column a query needs, the database answers from the index alone without touching the table (an **index-only scan**). In Postgres you can add payload columns with `INCLUDE`.",
          "**Selectivity** matters: an index on `status` with 3 values (pending, paid, shipped) barely helps, because each value matches a third of the table. The planner will often ignore it. Partial indexes fix this when you only query the rare value.",
        ],
        code: {
          language: "sql",
          content: `-- Feed of a user's latest orders: served entirely from the index
CREATE INDEX idx_orders_user_time
  ON orders (user_id, created_at DESC) INCLUDE (total, status);

-- Only index the rare rows you actually query
CREATE INDEX idx_orders_pending ON orders (created_at) WHERE status = 'pending';

-- Enforce uniqueness and get a fast lookup at the same time
CREATE UNIQUE INDEX idx_orders_code ON orders (order_code);`,
        },
      },
      {
        heading: "5. The cost of indexes",
        bullets: [
          "**Every write updates every index.** A table with 8 indexes does roughly 9 writes per insert. Write-heavy tables should keep few indexes.",
          "**Storage:** indexes can be as large as the table itself.",
          "**Memory:** hot indexes must fit in RAM (buffer pool) to stay fast.",
          "**Building on a live table:** a plain `CREATE INDEX` locks writes. Use `CREATE INDEX CONCURRENTLY` (Postgres) or online DDL tools (gh-ost, pt-online-schema-change for MySQL).",
        ],
        callout: {
          kind: "warning",
          text: "Unused indexes are pure cost. Check pg_stat_user_indexes (or the MySQL sys schema) and drop indexes with zero scans.",
        },
      },
      {
        heading: "6. Choosing indexes from query patterns",
        paragraphs: [
          "Indexes should be designed from the **queries**, not from the schema. List the hot queries, their frequency and latency targets, then design the smallest set of indexes that serves them. Verify with `EXPLAIN ANALYZE`: look for `Seq Scan` on big tables and for sorts that could be avoided.",
        ],
      },
      {
        heading: "7. When the database index is not enough",
        bullets: [
          "**Full-text search** with relevance ranking and typo tolerance: move to a search engine fed by change data capture.",
          "**Analytics over billions of rows** (sum, group by): use a columnar warehouse; row-store indexes do not help aggregations much.",
          "**Reporting queries hurting production:** run them on a read replica with its own indexes strategy.",
        ],
      },
    ],
    architecture: {
      caption:
        "An orders system where each workload gets the right index: B-tree indexes on the primary for OLTP queries, a replica for reports, CDC into a search index for full-text, a warehouse for analytics, and slow-query monitoring to find missing indexes.",
      nodes: [
        { id: "client", kind: "client", label: "Web / Mobile", x: 0, y: 140 },
        { id: "lb", kind: "lb", x: 260, y: 125 },
        { id: "svc", kind: "service", label: "Orders Service", x: 520, y: 140 },
        { id: "primary", kind: "sql", label: "Orders DB (primary)", x: 780, y: 140 },
        { id: "replica", kind: "sql", label: "Read Replica", x: 780, y: 280 },
        { id: "reporting", kind: "service", label: "Reporting API", x: 520, y: 420 },
        { id: "warehouse", kind: "warehouse", label: "Data Warehouse", x: 1040, y: 420 },
        { id: "cdc", kind: "queue", label: "CDC Stream", x: 1040, y: 140 },
        { id: "search", kind: "search", label: "Search Index", x: 1040, y: 0 },
        { id: "slowlog", kind: "monitoring", label: "Slow Query Log", x: 260, y: 420 },
        { id: "migrate", kind: "worker", label: "Index Migration Job", x: 1040, y: 280 },
      ],
      edges: [
        ["client", "lb"],
        ["lb", "svc"],
        ["svc", "primary", "indexed queries"],
        ["primary", "replica", "replicate"],
        ["reporting", "replica", "report queries"],
        ["replica", "warehouse", "nightly ETL"],
        ["primary", "cdc", "change events"],
        ["cdc", "search"],
        ["svc", "search", "full-text search"],
        ["primary", "slowlog", "slow queries"],
        ["migrate", "primary", "build index online"],
      ],
    },
    walkthrough: [
      { title: "User opens order history", detail: "The Orders Service runs `WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`. The composite index `(user_id, created_at DESC)` returns the 20 rows in order with no sort step." },
      { title: "Lookup by order code", detail: "Customer support searches `order_code = 'A7X9'`. The unique index both guarantees no duplicates and gives a single-row lookup." },
      { title: "Writes update indexes", detail: "Placing an order inserts one row and updates each index on the table, so the team keeps the orders table to 4 indexes." },
      { title: "Search by product name", detail: "Free-text queries like \"blue running shoes\" go to the search index, which is updated from the primary via CDC within a few seconds." },
      { title: "Reports run on the replica", detail: "Finance's heavy monthly report runs on the read replica so its large scans never compete with checkout traffic." },
      { title: "Finding missing indexes", detail: "The slow query log flags a query scanning 40M rows. The team adds an index using the migration job with `CREATE INDEX CONCURRENTLY`, so writes keep flowing." },
    ],
    cases: [
      { scenario: "Query filters on the second column of a composite index only", handling: "The index cannot be used efficiently (leftmost-prefix rule). Add a separate index or reorder columns if that query is hot." },
      { scenario: "Low-cardinality column such as status", handling: "A full index rarely helps. Use a partial index on the rare value (`WHERE status = 'pending'`) or combine it with a selective column." },
      { scenario: "Adding an index to a 500M-row table in production", handling: "Use an online build (`CREATE INDEX CONCURRENTLY` or gh-ost). It takes longer but does not block writes. Monitor replication lag while it runs." },
      { scenario: "Write-heavy event table slows down", handling: "Too many indexes multiply write cost. Drop unused ones, or move the table to an LSM-based store designed for heavy appends." },
      { scenario: "Function applied to an indexed column", handling: "`WHERE LOWER(email) = ?` skips a plain index on email. Create an expression index on `LOWER(email)` or store a normalized column." },
      { scenario: "Pagination with large OFFSET", handling: "`OFFSET 100000` still walks 100k index entries. Use keyset (cursor) pagination: `WHERE created_at < :last_seen ORDER BY created_at DESC LIMIT 20`." },
      { scenario: "Planner picks the wrong index", handling: "Statistics are stale or skewed. Run ANALYZE, raise statistics targets for skewed columns, and check the plan with EXPLAIN ANALYZE before forcing hints." },
    ],
    tradeoffs: [
      { option: "Many indexes", pros: "Most read queries are fast", cons: "Slower writes, more storage and memory, longer migrations" },
      { option: "Few indexes", pros: "Fast writes, small footprint", cons: "Some queries fall back to scans" },
      { option: "B-tree (row store)", pros: "Great for point lookups and ranges in OLTP", cons: "Weak for aggregations over billions of rows" },
      { option: "Separate search / warehouse", pros: "Each workload gets purpose-built indexes", cons: "Eventual consistency and extra pipelines to operate" },
    ],
    interviewQuestions: [
      { question: "What index would you create for a user's most recent orders?", answer: "A composite B-tree index on (user_id, created_at DESC), optionally INCLUDE the displayed columns so it's an index-only scan. It filters by user and returns rows already sorted." },
      { question: "Why not index every column?", answer: "Each index slows every insert/update/delete, uses storage and RAM, and the planner can only use a few per query anyway. Index for the hot queries only." },
      { question: "How do B-tree and LSM-tree indexes differ?", answer: "B-trees update pages in place and are read-optimized. LSM-trees buffer writes in memory and flush sorted files, compacting later; they excel at write-heavy workloads at the cost of read amplification." },
      { question: "How do you add an index to a huge live table?", answer: "Build it online (CREATE INDEX CONCURRENTLY in Postgres or an online schema-change tool in MySQL), during low traffic, watching replication lag and disk space." },
      { question: "Why is OFFSET pagination slow and what replaces it?", answer: "The database must walk and discard all skipped rows. Keyset pagination uses the last seen sort value in a WHERE clause, so each page is a direct index seek." },
    ],
    keyTakeaways: [
      "Design indexes from the hot queries, then verify with EXPLAIN ANALYZE.",
      "Composite index column order: equality columns first, then range/sort column.",
      "Every index is a write tax; drop the ones nobody uses.",
      "Use online index builds on large production tables.",
      "Full-text search and analytics belong in purpose-built stores fed by CDC/ETL.",
    ],
    challenges: [
      {
        id: "multi-tenant-indexes",
        title: "Multi-tenant SaaS orders",
        level: "Intermediate",
        description: "The orders system now serves 5,000 merchant tenants in one database. Every query must be scoped by tenant, and one big tenant must not slow the others.",
        requirements: [
          "Add tenant_id as the leading column of the main indexes",
          "Decide when a large tenant moves to its own shard or database",
          "Show how row-level security or the service layer enforces tenant isolation",
        ],
        hints: ["(tenant_id, user_id, created_at) keeps each tenant's data contiguous in the index.", "Citus-style distribution by tenant_id is a common next step."],
      },
      {
        id: "geo-search",
        title: "Find nearby stores",
        level: "Intermediate",
        description: "Add a \"stores within 5 km that have this product in stock\" feature to the system.",
        requirements: [
          "Choose a geospatial index (PostGIS GiST, geohash, or the search engine's geo type)",
          "Combine the geo filter with an inventory filter efficiently",
          "Explain how stock updates reach the index",
        ],
        hints: ["Geohash prefixes turn a radius search into a few prefix range scans.", "Elasticsearch supports geo_distance plus term filters in one query."],
      },
      {
        id: "zero-downtime-migration",
        title: "Zero-downtime schema change",
        level: "Advanced",
        description: "You must split `orders.address` into structured columns and index `city`, on a 2 TB table with 3,000 writes/sec, without downtime.",
        requirements: [
          "Describe the expand-migrate-contract steps",
          "Backfill in small batches with throttling",
          "Build the new index online and switch reads safely",
        ],
        hints: ["Dual-write old and new columns during the transition.", "Throttle the backfill based on replication lag."],
      },
    ],
  },
  {
    id: "networking-api",
    category: "concepts",
    title: "Networking and API Design",
    summary:
      "Pick the right protocol for each kind of communication (REST, GraphQL, gRPC, WebSocket, SSE) and design APIs that page correctly, retry safely and evolve without breaking clients.",
    level: "Beginner",
    minutes: 22,
    lesson: [
      {
        heading: "1. The layers you need to know",
        paragraphs: [
          "You don't need to recite the OSI model, but you should know what each layer costs. **TCP** gives reliable ordered bytes but needs a handshake (1 round trip) plus **TLS** (1 more round trip with TLS 1.3). Between Singapore and Virginia a round trip is ~220 ms, so a cold HTTPS connection costs ~450 ms before the first byte. This is why connection reuse, HTTP/2 multiplexing and CDNs matter.",
        ],
        bullets: [
          "**HTTP/1.1:** one request at a time per connection; browsers open ~6 connections per host.",
          "**HTTP/2:** many concurrent streams over one connection, header compression. The default for APIs today.",
          "**HTTP/3 (QUIC over UDP):** faster handshakes and no head-of-line blocking on lossy mobile networks.",
          "**UDP:** no reliability; used for video calls, games, DNS, where late data is worse than lost data.",
        ],
      },
      {
        heading: "2. Choosing a protocol",
        table: {
          headers: ["Protocol", "Best for", "Watch out for"],
          rows: [
            ["REST over HTTP", "Public APIs, CRUD on resources, cacheable reads", "Over/under-fetching for complex screens"],
            ["GraphQL", "Many client types needing different shapes of data", "Caching is harder; expensive queries need limits"],
            ["gRPC (HTTP/2 + Protobuf)", "Internal service-to-service calls, streaming", "Not browser-native; needs a proxy for web"],
            ["WebSocket", "Bidirectional real-time: chat, collaboration, games", "Stateful connections complicate load balancing"],
            ["Server-Sent Events", "Server-to-client push: notifications, live scores", "One direction only; text-based"],
            ["Long polling", "Real-time fallback when nothing else works", "Wasteful at scale"],
          ],
        },
        callout: {
          kind: "tip",
          text: "Default answer in an interview: REST for the public API, gRPC between internal services, and WebSocket or SSE only for the features that truly need push.",
        },
      },
      {
        heading: "3. Designing REST resources",
        bullets: [
          "Use plural nouns and HTTP verbs: `GET /orders/{id}`, `POST /orders`, `PATCH /orders/{id}`, `DELETE /orders/{id}`.",
          "Nest only one level for ownership: `GET /users/{id}/orders`.",
          "Take the user identity from the auth token, never from a `userId` field in the body.",
          "Return precise status codes: 201 Created, 400 validation, 401 unauthenticated, 403 forbidden, 404, 409 conflict, 429 rate limited, 503 retry later.",
        ],
        code: {
          language: "http",
          content: `POST /v1/orders
Authorization: Bearer <token>
Idempotency-Key: 9f1c2a7e-...
{ "items": [{ "sku": "SHOE-42", "qty": 1 }], "addressId": "addr_77" }

201 Created
Location: /v1/orders/ord_123
{ "id": "ord_123", "status": "pending", "total": 59.90 }`,
        },
      },
      {
        heading: "4. Pagination",
        paragraphs: [
          "**Offset pagination** (`?page=50&size=20`) is simple but slow on deep pages and unstable: if new items arrive while you scroll, you see duplicates or miss rows.",
          "**Cursor (keyset) pagination** returns an opaque cursor encoding the last item's sort key. The next request continues exactly after it, in constant time, even while new data is inserted.",
        ],
        code: {
          language: "http",
          content: `GET /v1/posts/77/comments?limit=20&cursor=eyJ0IjoiMjAyNi0xMC0yMVQxMDowMDowMFoiLCJpZCI6OTk4fQ

200 OK
{ "data": [ ...20 comments... ], "nextCursor": "eyJ0IjoiMjAyNi0xMC0yMVQwOTo1ODoxMloiLCJpZCI6OTc4fQ" }`,
        },
      },
      {
        heading: "5. Idempotency and retries",
        paragraphs: [
          "Networks fail in the worst way: the request succeeded but the response was lost. The client retries, and without protection the customer is charged twice.",
          "`GET`, `PUT` and `DELETE` are idempotent by definition. For `POST`, require an **Idempotency-Key** header: the server stores `(key → response)` for 24 hours, and a retry with the same key returns the stored response instead of executing again.",
        ],
        bullets: [
          "Clients retry with **exponential backoff and jitter** (e.g. 100 ms, 200 ms, 400 ms ± random).",
          "Servers set **timeouts** on every outbound call, shorter than the caller's timeout.",
          "Only retry errors that are safe to retry: timeouts, 429, 502, 503, 504.",
        ],
      },
      {
        heading: "6. Versioning and evolution",
        bullets: [
          "**Additive changes are free:** new optional fields and new endpoints don't break clients, if clients ignore unknown fields.",
          "**Breaking changes need a new version:** `/v2/...` in the path (most common), or a header.",
          "Support the old version for a published deprecation window; mobile apps may stay on old versions for a year.",
          "In gRPC, never reuse Protobuf field numbers; mark removed fields `reserved`.",
        ],
      },
      {
        heading: "7. The API gateway",
        paragraphs: [
          "An API gateway is the single front door: it terminates TLS, authenticates tokens, applies rate limits, routes `/v1/orders` to the Orders service, and records metrics. A **Backend-for-Frontend (BFF)** is a thin aggregation layer per client type (often GraphQL) so the mobile app makes one call per screen instead of seven.",
        ],
        callout: {
          kind: "warning",
          text: "Keep business logic out of the gateway. It should route, authenticate and protect, not decide order totals.",
        },
      },
    ],
    architecture: {
      caption:
        "One platform, several protocols: the gateway authenticates and routes; web and mobile use a GraphQL BFF, partners use REST with idempotency keys, internal services talk gRPC, and real-time updates flow from an event bus to WebSocket/SSE servers.",
      nodes: [
        { id: "web", kind: "client", label: "Web App", x: 0, y: 0 },
        { id: "mobile", kind: "mobile", x: 0, y: 280 },
        { id: "partner", kind: "external", label: "Partner Systems", x: 0, y: 560 },
        { id: "gateway", kind: "gateway", x: 260, y: 280 },
        { id: "auth", kind: "auth", x: 260, y: 0 },
        { id: "bff", kind: "service", label: "GraphQL BFF", x: 520, y: 140 },
        { id: "rest", kind: "service", label: "Public REST API", x: 520, y: 280 },
        { id: "ws", kind: "websocket", label: "WebSocket / SSE", x: 520, y: 420 },
        { id: "idem", kind: "cache", label: "Idempotency Keys", x: 780, y: 0 },
        { id: "users", kind: "service", label: "User Svc (gRPC)", x: 780, y: 140 },
        { id: "orders", kind: "service", label: "Order Svc (gRPC)", x: 780, y: 280 },
        { id: "bus", kind: "queue", label: "Event Bus", x: 780, y: 420 },
        { id: "db", kind: "sql", label: "Orders DB", x: 1040, y: 275 },
      ],
      edges: [
        ["web", "gateway", "HTTPS"],
        ["mobile", "gateway", "HTTP/2"],
        ["partner", "gateway", "REST + API key"],
        ["gateway", "auth", "verify token"],
        ["gateway", "bff", "/graphql"],
        ["gateway", "rest", "/v1/*"],
        ["gateway", "ws", "upgrade"],
        ["bff", "users", "gRPC"],
        ["bff", "orders", "gRPC"],
        ["rest", "orders", "gRPC"],
        ["rest", "idem", "dedupe POST"],
        ["orders", "db"],
        ["orders", "bus", "OrderUpdated"],
        ["bus", "ws", "push"],
      ],
    },
    walkthrough: [
      { title: "Connect", detail: "The mobile app holds one long-lived HTTP/2 connection to the gateway, so each request skips the TCP and TLS handshakes." },
      { title: "Authenticate", detail: "The gateway validates the JWT signature (cached keys from the Auth Service) and attaches the user id to the request; services never trust a user id from the body." },
      { title: "Fetch a screen", detail: "The order-history screen sends one GraphQL query to the BFF, which fans out in parallel over gRPC to the User and Order services and returns exactly the fields the screen needs." },
      { title: "Partner creates an order", detail: "A partner calls `POST /v1/orders` with an Idempotency-Key. The REST API records the key, calls the Order service, and stores the response against the key." },
      { title: "Retry is safe", detail: "The partner's network drops the response and it retries. The REST API finds the key and returns the stored 201 response without creating a second order." },
      { title: "Real-time update", detail: "The Order service publishes OrderUpdated to the event bus. The WebSocket/SSE tier pushes the new status to the web and mobile clients that are subscribed." },
    ],
    cases: [
      { scenario: "Client retries a POST after a timeout", handling: "The idempotency key maps to the original result, so the retry returns the same response and no duplicate is created." },
      { scenario: "Mobile app on an old API version", handling: "Keep /v1 running alongside /v2 during the deprecation window; only make additive changes inside a version." },
      { scenario: "GraphQL query asks for deeply nested data", handling: "Enforce query depth and complexity limits, and persisted queries for first-party clients, so one request cannot fan out into thousands of calls." },
      { scenario: "WebSocket server restarts", handling: "Clients reconnect with backoff and send their last received event id; the server replays missed events from the bus or a short buffer." },
      { scenario: "Downstream gRPC service is slow", handling: "Per-call deadlines propagate through the chain; circuit breakers stop calling a failing service and return a degraded response quickly." },
      { scenario: "New items arrive while a user paginates", handling: "Cursor pagination anchors on the last seen sort key, so the next page has no duplicates or gaps." },
      { scenario: "Large file upload through the API", handling: "Don't stream it through the gateway; return a presigned object-storage URL and let the client upload directly." },
    ],
    tradeoffs: [
      { option: "REST", pros: "Simple, cacheable, universally understood", cons: "Multiple round trips for complex screens" },
      { option: "GraphQL", pros: "One request per screen, flexible fields", cons: "Harder HTTP caching, needs cost limits" },
      { option: "gRPC", pros: "Fast binary encoding, strict contracts, streaming", cons: "Not browser-native, harder to debug by hand" },
      { option: "WebSocket vs SSE", pros: "WebSocket is bidirectional; SSE is simple HTTP with auto-reconnect", cons: "WebSocket needs sticky routing; SSE is one-way only" },
    ],
    interviewQuestions: [
      { question: "How do you make POST /payments safe to retry?", answer: "Require an Idempotency-Key header, store key → result atomically with a unique constraint, and return the stored result for repeats. Expire keys after a day or so." },
      { question: "Offset or cursor pagination for a social feed?", answer: "Cursor. It's constant time per page and stable while new posts arrive, unlike OFFSET which gets slower with depth and shows duplicates." },
      { question: "When would you choose gRPC over REST?", answer: "For internal service-to-service traffic where you control both sides: you get strict schemas, efficient binary encoding, deadlines and streaming. Keep REST for public and browser clients." },
      { question: "WebSocket or SSE for live notifications?", answer: "SSE if the server only pushes to the client: it's plain HTTP, auto-reconnects and passes through proxies easily. WebSocket when the client also sends frequent messages, like chat." },
      { question: "How do you evolve an API without breaking clients?", answer: "Make only additive changes within a version, have clients ignore unknown fields, and introduce a new version for breaking changes with a deprecation window and usage monitoring." },
    ],
    keyTakeaways: [
      "REST outside, gRPC inside, WebSocket/SSE only where push is required.",
      "Use cursor pagination for anything that grows or changes while users browse.",
      "Idempotency keys plus backoff-with-jitter make retries safe.",
      "Version for breaking changes; keep changes additive within a version.",
      "The gateway authenticates and routes; business logic stays in services.",
    ],
    challenges: [
      {
        id: "public-webhooks",
        title: "Outgoing webhooks for partners",
        level: "Intermediate",
        description: "Partners want to be notified when their orders change instead of polling. Add a reliable webhook delivery system.",
        requirements: [
          "Consume OrderUpdated events and deliver signed HTTP callbacks",
          "Retry with exponential backoff for up to 24 hours, then dead-letter",
          "Include an event id so partners can dedupe",
        ],
        hints: ["Sign payloads with HMAC-SHA256 and a per-partner secret.", "Isolate slow partners with per-partner queues."],
      },
      {
        id: "api-versioning",
        title: "Ship v2 of the orders API",
        level: "Beginner",
        description: "The order model changes shape (multiple shipments per order). Introduce /v2 without breaking existing /v1 integrations.",
        requirements: [
          "Route /v1 and /v2 at the gateway",
          "Show how v1 responses are produced from the new model",
          "Plan deprecation: usage metrics, announcements, sunset date",
        ],
        hints: ["A translation layer can map v2 data to v1 shapes.", "Return a Sunset header on deprecated endpoints."],
      },
      {
        id: "realtime-collab",
        title: "Live order tracking map",
        level: "Advanced",
        description: "Customers watch the courier move on a map in real time, with location updates every 3 seconds for 200k concurrent viewers.",
        requirements: [
          "Ingest courier GPS updates efficiently",
          "Fan out updates only to viewers of that order",
          "Handle reconnects without losing the current position",
        ],
        hints: ["Clients only need the latest position, not every point.", "Partition WebSocket subscriptions by order id."],
      },
    ],
  },
  {
    id: "load-balancing",
    category: "concepts",
    title: "Load Balancing",
    summary:
      "Distribute traffic across servers and regions: L4 vs L7 balancers, balancing algorithms, health checks, connection draining, and global routing with GeoDNS and failover.",
    level: "Beginner",
    minutes: 20,
    lesson: [
      {
        heading: "1. What a load balancer does",
        paragraphs: [
          "A load balancer gives clients one stable address while spreading requests over many interchangeable servers. That makes horizontal scaling possible, hides individual server failures, and lets you deploy one server at a time without downtime.",
        ],
        bullets: [
          "**Distribute** requests by an algorithm.",
          "**Detect failures** with health checks and stop sending traffic to bad servers.",
          "**Terminate TLS** so backends deal with plain HTTP (optional).",
          "**Drain** servers gracefully during deploys.",
        ],
      },
      {
        heading: "2. Layer 4 vs Layer 7",
        table: {
          headers: ["", "L4 (transport)", "L7 (application)"],
          rows: [
            ["Sees", "IP addresses and ports", "Full HTTP: path, headers, cookies"],
            ["Routing", "Per connection", "Per request (e.g. /api vs /media)"],
            ["Speed", "Very fast, millions of connections", "More CPU per request"],
            ["Features", "Pass-through, good for WebSocket/TCP", "TLS termination, retries, header rewrite, caching"],
            ["Examples", "AWS NLB, LVS, Maglev", "AWS ALB, Nginx, Envoy, HAProxy (HTTP mode)"],
          ],
        },
        callout: {
          kind: "tip",
          text: "Common production stack: GeoDNS → L4 balancer (or anycast) per region → L7 proxies → services. Each layer does what it is best at.",
        },
      },
      {
        heading: "3. Balancing algorithms",
        bullets: [
          "**Round robin:** each server in turn. Fine when requests are similar and servers identical.",
          "**Weighted round robin:** bigger servers get proportionally more traffic; also used for canary releases (5% to the new version).",
          "**Least connections / least outstanding requests:** best when request durations vary a lot (some take 5 ms, some 5 s).",
          "**Power of two choices:** pick two random servers, send to the less loaded one. Nearly as good as least-connections with far less coordination.",
          "**Consistent hashing on a key:** the same user or cache key always goes to the same server, for cache locality.",
        ],
      },
      {
        heading: "4. Health checks and failure detection",
        bullets: [
          "**Active checks:** the balancer calls `GET /healthz` every 5 s; 3 failures mark a server down, 2 successes mark it up.",
          "**Passive checks:** watch real traffic; eject a server that returns many 5xx (outlier detection).",
          "**Liveness vs readiness:** liveness says the process is alive; readiness says it can take traffic (DB connections warm, caches loaded).",
        ],
        callout: {
          kind: "warning",
          text: "Don't make /healthz check every dependency. If the shared database blips, every server reports unhealthy and the balancer removes the whole fleet at once.",
        },
      },
      {
        heading: "5. Sessions and statefulness",
        paragraphs: [
          "**Sticky sessions** (always send a user to the same server) feel convenient but cause uneven load and lose sessions when a server dies. Prefer **stateless** servers: keep sessions in a shared store such as Redis or in a signed token, so any server can handle any request.",
          "Long-lived connections (WebSocket) are naturally sticky per connection; balance them at L4 and rebalance gradually when servers are added.",
        ],
      },
      {
        heading: "6. Global load balancing",
        bullets: [
          "**GeoDNS / latency-based DNS:** resolve the domain to the nearest healthy region. Simple, but DNS caches mean failover takes TTL seconds to minutes; keep TTLs at 30–60 s.",
          "**Anycast:** the same IP is announced from many locations and routing sends users to the closest. Used by CDNs and Cloudflare; failover is fast because routes withdraw automatically.",
          "**Active-active vs active-passive:** active-active serves traffic from all regions (needs data replication strategy); active-passive keeps a warm standby.",
        ],
      },
      {
        heading: "7. Making the load balancer itself reliable",
        paragraphs: [
          "A single balancer is a single point of failure. Run balancers in pairs or fleets (active-active behind ECMP, or active-passive with a floating virtual IP via VRRP/keepalived), or use a managed cloud balancer that is already distributed across zones.",
        ],
        bullets: [
          "**Connection draining:** during deploys, stop new requests to a server but let in-flight ones finish (e.g. 30 s).",
          "**Slow start:** ramp traffic to a newly added server so cold caches and JIT warm up.",
          "**Retry budgets:** let the L7 balancer retry idempotent requests on another server, but cap retries to ~10% of traffic to avoid retry storms.",
        ],
      },
    ],
    architecture: {
      caption:
        "Two regions behind GeoDNS. Each region has an L7 balancer in front of stateless app servers; sessions live in Redis so any server can serve any user. A health checker probes the regions and flips DNS on regional failure.",
      nodes: [
        { id: "users", kind: "client", label: "Users", x: 0, y: 280 },
        { id: "dns", kind: "dns", label: "GeoDNS", x: 260, y: 280 },
        { id: "lbA", kind: "lb", label: "Region A L7 LB", x: 520, y: 140 },
        { id: "lbB", kind: "lb", label: "Region B L7 LB", x: 520, y: 420 },
        { id: "a1", kind: "service", label: "App A1", x: 780, y: 0 },
        { id: "a2", kind: "service", label: "App A2", x: 780, y: 140 },
        { id: "b1", kind: "service", label: "App B1", x: 780, y: 420 },
        { id: "b2", kind: "service", label: "App B2", x: 780, y: 560 },
        { id: "session", kind: "cache", label: "Session Store", x: 1040, y: 140 },
        { id: "health", kind: "monitoring", label: "Health Checker", x: 1040, y: 280 },
        { id: "db", kind: "sql", label: "Regional DB", x: 1040, y: 420 },
      ],
      edges: [
        ["users", "dns", "resolve"],
        ["dns", "lbA", "nearest region"],
        ["dns", "lbB"],
        ["lbA", "a1", "least requests"],
        ["lbA", "a2"],
        ["lbB", "b1"],
        ["lbB", "b2"],
        ["a1", "session"],
        ["a2", "session"],
        ["b1", "db"],
        ["b2", "db"],
        ["health", "lbA", "probe"],
        ["health", "dns", "failover"],
      ],
    },
    walkthrough: [
      { title: "Resolve", detail: "A user in Singapore resolves the domain; GeoDNS returns Region A's balancer address with a 60 s TTL." },
      { title: "Terminate and route", detail: "Region A's L7 balancer terminates TLS, inspects the path, and forwards the request to the app server with the fewest outstanding requests." },
      { title: "Stateless handling", detail: "App A2 loads the user's session from Redis, so it doesn't matter which server got the request." },
      { title: "Server failure", detail: "App A1 fails 3 consecutive health checks and is removed from rotation within ~15 s; in-flight idempotent requests are retried on A2." },
      { title: "Deploy", detail: "During a rolling deploy, each server is drained (no new requests, 30 s for in-flight ones), upgraded, then added back with slow start." },
      { title: "Region failure", detail: "The health checker sees Region A failing and updates GeoDNS. As cached DNS entries expire, users move to Region B within about a minute." },
    ],
    cases: [
      { scenario: "Requests have very different costs", handling: "Round robin overloads unlucky servers; use least outstanding requests or power-of-two-choices." },
      { scenario: "Health check depends on the database", handling: "A DB blip would mark every server unhealthy. Keep liveness shallow; use readiness for dependencies and never eject the entire pool (panic threshold)." },
      { scenario: "Newly added server gets flooded", handling: "Least-connections sends everything to the empty server. Use slow start to ramp its weight over a minute." },
      { scenario: "WebSocket servers after scaling out", handling: "Existing connections stay on old servers. Balance new connections to new servers and occasionally ask clients to reconnect to rebalance." },
      { scenario: "DNS failover is slow", handling: "Clients and resolvers cache DNS. Keep TTLs short (30–60 s) or use anycast / a global L4 balancer for faster failover." },
      { scenario: "The load balancer itself fails", handling: "Run an HA pair with a floating IP or a managed multi-zone balancer, so there is no single point of failure." },
      { scenario: "Retry storm during an outage", handling: "Cap L7 retries with a retry budget and only retry idempotent requests, otherwise retries multiply load on an already failing backend." },
    ],
    tradeoffs: [
      { option: "L4 balancer", pros: "Extremely fast, protocol-agnostic, good for long connections", cons: "No path routing, header logic or HTTP retries" },
      { option: "L7 balancer", pros: "Smart routing, TLS termination, retries, observability", cons: "More CPU and latency per request" },
      { option: "Sticky sessions", pros: "Easy with in-memory state", cons: "Uneven load; users lose sessions when a server dies" },
      { option: "GeoDNS vs anycast", pros: "GeoDNS is simple and cheap; anycast fails over in seconds", cons: "GeoDNS is limited by DNS caching; anycast needs BGP and network expertise" },
    ],
    interviewQuestions: [
      { question: "What's the difference between L4 and L7 load balancing?", answer: "L4 routes TCP/UDP connections by IP and port without reading content; it's fast and protocol-agnostic. L7 parses HTTP, so it can route by path or header, terminate TLS, retry and add headers, at higher CPU cost." },
      { question: "Which algorithm would you choose and why?", answer: "Least outstanding requests (or power-of-two-choices) for typical APIs with variable request times; weighted round robin for canaries; consistent hashing when cache locality per key matters." },
      { question: "How do you avoid the load balancer being a single point of failure?", answer: "Run several balancer instances across zones with a floating IP or ECMP, or use a managed balancer. At the global level, use DNS or anycast across regions." },
      { question: "Why avoid sticky sessions?", answer: "They create uneven load and lose user state when a server fails or is deployed. Keeping servers stateless with a shared session store lets any server handle any request." },
      { question: "How does a rolling deploy avoid dropping requests?", answer: "The balancer drains each server: it stops sending new requests, waits for in-flight ones to finish, then the server is replaced and re-added with slow start." },
    ],
    keyTakeaways: [
      "L4 for raw speed and long connections, L7 for smart HTTP routing.",
      "Least-requests or power-of-two-choices beat round robin when request costs vary.",
      "Health checks should be shallow; never let one dependency eject the whole fleet.",
      "Keep servers stateless so any server can take any request.",
      "Global balancing (GeoDNS/anycast) plus regional balancers gives regional failover.",
    ],
    challenges: [
      {
        id: "canary-releases",
        title: "Canary releases",
        level: "Beginner",
        description: "Release new versions to 1%, then 10%, then 100% of traffic, and roll back automatically if errors rise.",
        requirements: [
          "Weighted routing between stable and canary pools",
          "Compare error rate and latency of canary vs stable",
          "Automatic rollback rule",
        ],
        hints: ["Route internal employees to the canary first using a header.", "Argo Rollouts and Flagger automate this on Kubernetes."],
      },
      {
        id: "websocket-tier",
        title: "Add a WebSocket tier",
        level: "Intermediate",
        description: "The product adds live chat. 2M concurrent WebSocket connections must be balanced across regions without breaking the existing HTTP setup.",
        requirements: [
          "L4 balancing for WebSocket connections",
          "Strategy to rebalance connections after scale-out",
          "Connection draining during deploys (ask clients to reconnect)",
        ],
        hints: ["Each server can hold ~50–100k idle connections.", "Send a 'reconnect' control frame with jitter to drain gradually."],
      },
      {
        id: "active-active",
        title: "Active-active multi-region",
        level: "Advanced",
        description: "Both regions must serve reads and writes at all times, and a region loss must not lose more than 1 second of writes.",
        requirements: [
          "Data replication strategy between regions",
          "Decide which data is region-homed vs global",
          "Show the failover sequence and conflict handling",
        ],
        hints: ["Home each user to one region for writes to avoid conflicts.", "Synchronous cross-region replication costs ~100+ ms per write."],
      },
    ],
  },
  {
    id: "rate-limiting",
    category: "concepts",
    title: "Rate Limiting",
    summary:
      "Protect services and enforce fair usage: fixed and sliding windows, token and leaky buckets, distributed counters in Redis with Lua, and the headers clients need to back off.",
    level: "Intermediate",
    minutes: 20,
    lesson: [
      {
        heading: "1. Why rate limit?",
        bullets: [
          "**Protect capacity:** one misbehaving client or a retry storm can't take the service down for everyone.",
          "**Fairness and pricing:** free tier gets 100 requests/min, paid gets 10,000.",
          "**Security:** slow down credential stuffing, scraping and brute force (e.g. 5 login attempts per minute per account).",
          "**Cost control:** cap calls to expensive downstream APIs (SMS, LLMs, payment providers).",
        ],
      },
      {
        heading: "2. Algorithms",
        table: {
          headers: ["Algorithm", "How it works", "Pros", "Cons"],
          rows: [
            ["Fixed window", "Counter per key per minute, reset each minute", "Tiny memory, trivial", "2× burst at window edges (59s + 0s)"],
            ["Sliding window log", "Store every request timestamp; count those in last 60 s", "Exact", "Memory grows with request rate"],
            ["Sliding window counter", "Weighted mix of current and previous window counts", "Smooth, 2 counters per key", "Approximate (usually within ~1%)"],
            ["Token bucket", "Bucket of capacity B refills at R tokens/s; each request takes one", "Allows controlled bursts, cheap", "Two parameters to tune"],
            ["Leaky bucket", "Requests enter a queue drained at a constant rate", "Perfectly smooth output", "Adds queueing delay; bursts wait"],
          ],
        },
        callout: {
          kind: "tip",
          text: "Token bucket is the safe default (used by AWS API Gateway and Stripe): capacity sets the burst size, refill rate sets the sustained rate.",
        },
      },
      {
        heading: "3. Token bucket in detail",
        paragraphs: [
          "Store two values per key: `tokens` and `last_refill`. On each request, add `(now − last_refill) × rate` tokens (capped at capacity), then take one if available. No background job is needed; refill is computed lazily.",
          "Example: capacity 20, rate 5/s. A client can burst 20 requests instantly, then sustain 5 per second. An idle client regains its full burst after 4 seconds.",
        ],
      },
      {
        heading: "4. Where to enforce",
        bullets: [
          "**Edge / CDN / WAF:** coarse per-IP limits against floods, before traffic reaches you.",
          "**API gateway:** per API key or user, per endpoint; this is where most product limits live.",
          "**Service level:** protect a specific expensive operation or downstream dependency.",
          "**Client side:** well-behaved SDKs throttle themselves and honor Retry-After.",
        ],
      },
      {
        heading: "5. Distributed counting with Redis",
        paragraphs: [
          "With 10 gateway instances, local in-memory counters let a client get 10× its limit. Use a shared store: Redis handles 100k+ operations per second per shard with sub-millisecond latency. The read-modify-write must be **atomic**, so run it as a Lua script (Redis executes scripts single-threaded).",
        ],
        code: {
          language: "lua",
          content: `-- KEYS[1] = bucket key, ARGV = capacity, refill_per_sec, now_ms
local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local cap, rate, now = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
local tokens = tonumber(b[1]) or cap
local ts = tonumber(b[2]) or now
tokens = math.min(cap, tokens + (now - ts) / 1000 * rate)
local allowed = tokens >= 1
if allowed then tokens = tokens - 1 end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(cap / rate * 1000) * 2)
return { allowed and 1 or 0, math.floor(tokens) }`,
        },
        callout: {
          kind: "warning",
          text: "Decide the failure mode up front: if Redis is unreachable, most APIs fail open (allow traffic, rely on local fallback limits) rather than rejecting every request.",
        },
      },
      {
        heading: "6. Telling clients what happened",
        code: {
          language: "http",
          content: `HTTP/1.1 429 Too Many Requests
Retry-After: 12
RateLimit-Limit: 100
RateLimit-Remaining: 0
RateLimit-Reset: 12
Content-Type: application/json

{ "error": "rate_limited", "message": "100 requests per minute exceeded" }`,
        },
        paragraphs: [
          "Return 429 with `Retry-After` so clients back off instead of hammering you. Include remaining quota headers on successful responses too, so SDKs can slow down before they hit the wall.",
        ],
      },
      {
        heading: "7. Designing the limits",
        bullets: [
          "**Key choice:** API key or user id for authenticated traffic; IP (careful with shared NAT and mobile carriers) for anonymous traffic; account id for login attempts.",
          "**Multiple tiers at once:** e.g. 10/s burst and 10,000/day quota, both checked.",
          "**Per-endpoint costs:** a search request may cost 5 tokens, a read 1.",
          "**Load shedding is different:** rate limits enforce fairness per client; load shedding drops low-priority traffic when the whole system is overloaded.",
        ],
      },
    ],
    architecture: {
      caption:
        "Requests pass a coarse edge limit, then a gateway fleet that checks per-key token buckets atomically in a shared Redis cluster. Limits come from a config service, and throttle events feed an abuse detector that can block keys automatically.",
      nodes: [
        { id: "client", kind: "client", label: "API Clients", x: 0, y: 140 },
        { id: "edge", kind: "lb", label: "Edge LB / WAF", x: 260, y: 125 },
        { id: "gw1", kind: "gateway", label: "Gateway 1", x: 520, y: 0 },
        { id: "gw2", kind: "gateway", label: "Gateway 2", x: 520, y: 140 },
        { id: "gw3", kind: "gateway", label: "Gateway N", x: 520, y: 280 },
        { id: "redis", kind: "cache", label: "Redis (buckets)", x: 780, y: 140 },
        { id: "config", kind: "service", label: "Limits Config", x: 1040, y: 0 },
        { id: "backend", kind: "service", label: "Backend API", x: 780, y: 280 },
        { id: "events", kind: "queue", label: "Throttle Events", x: 780, y: 420 },
        { id: "abuse", kind: "stream", label: "Abuse Detector", x: 1040, y: 420 },
      ],
      edges: [
        ["client", "edge", "HTTPS"],
        ["edge", "gw1"],
        ["edge", "gw2", "per-IP limit"],
        ["edge", "gw3"],
        ["gw1", "redis"],
        ["gw2", "redis", "Lua token bucket"],
        ["gw3", "redis"],
        ["config", "gw1", "push limits"],
        ["gw2", "backend", "allowed"],
        ["gw3", "backend"],
        ["gw3", "events", "429 events"],
        ["events", "abuse"],
        ["abuse", "config", "auto-block key"],
      ],
    },
    walkthrough: [
      { title: "Edge filter", detail: "The edge balancer/WAF applies a coarse per-IP limit (e.g. 1,000 req/s) to absorb floods before they reach the gateways." },
      { title: "Identify the caller", detail: "A gateway authenticates the API key and looks up its plan (e.g. capacity 20, refill 100/min) from limits config cached in memory." },
      { title: "Atomic check", detail: "The gateway runs the token-bucket Lua script in Redis on key `rl:{apiKey}`. Redis returns allowed=1 and 7 tokens left in under a millisecond." },
      { title: "Forward or reject", detail: "Allowed requests go to the backend with RateLimit-Remaining headers on the response. Denied requests get 429 with Retry-After." },
      { title: "Learn from throttling", detail: "Every 429 is published to a throttle-events stream. The abuse detector spots keys that are throttled continuously or rotate IPs." },
      { title: "Automatic action", detail: "The detector writes a block or lower limit into the config service, which pushes it to all gateways within seconds." },
    ],
    cases: [
      { scenario: "Redis is unavailable", handling: "Fail open with a conservative local in-memory limiter per gateway (limit ÷ number of gateways), and alert. Rejecting all traffic would turn a cache outage into a full outage." },
      { scenario: "Burst at the fixed-window boundary", handling: "A client sends 100 at 0:59 and 100 at 1:00. Use a sliding window counter or token bucket to cap bursts properly." },
      { scenario: "Many users behind one IP (office NAT, mobile carrier)", handling: "Prefer authenticated keys; for anonymous traffic use generous per-IP limits plus device or session signals." },
      { scenario: "Hot key in Redis from one huge customer", handling: "Shard bucket keys across the cluster; for very high limits, give each gateway a local token allowance refilled from Redis in batches." },
      { scenario: "Clients retry immediately on 429", handling: "Return Retry-After and document exponential backoff; for repeat offenders, extend the penalty window." },
      { scenario: "Clock differences between gateways", handling: "Use Redis server time (TIME command) inside the script instead of each gateway's clock." },
      { scenario: "Distributed attack across thousands of IPs", handling: "Per-IP limits don't help; rely on edge WAF/bot detection, per-account limits, and anomaly detection on aggregate traffic." },
    ],
    tradeoffs: [
      { option: "Fixed window", pros: "Simplest, one counter per key", cons: "Allows double bursts at window edges" },
      { option: "Sliding window counter", pros: "Smooth and cheap", cons: "Approximate" },
      { option: "Token bucket", pros: "Controlled bursts, cheap, industry standard", cons: "Burst size must be tuned per plan" },
      { option: "Central Redis vs local limits", pros: "Redis is accurate across all gateways", cons: "Adds a network hop and a dependency; local is fast but inaccurate" },
    ],
    interviewQuestions: [
      { question: "Which rate limiting algorithm would you use and why?", answer: "Token bucket: it allows short bursts up to the bucket size while enforcing a sustained rate, needs only two values per key, and is easy to implement atomically." },
      { question: "How do you rate limit across 20 gateway instances?", answer: "Keep counters in a shared Redis cluster and update them atomically with a Lua script, keyed by API key. Optionally batch tokens locally for very high limits." },
      { question: "What happens if Redis goes down?", answer: "Most systems fail open with a degraded local limiter and alerting, because blocking all traffic is worse than briefly allowing some overuse. Security-critical limits like login may fail closed." },
      { question: "What should the client receive when limited?", answer: "HTTP 429 with Retry-After and RateLimit headers, plus a clear error body, so clients can back off correctly." },
      { question: "How is rate limiting different from load shedding?", answer: "Rate limiting enforces per-client fairness at all times. Load shedding drops low-priority work globally when the system is overloaded, regardless of who sent it." },
    ],
    keyTakeaways: [
      "Token bucket is the default: capacity = burst, refill = sustained rate.",
      "Enforce limits in layers: edge per IP, gateway per key, service per operation.",
      "Distributed limits need a shared atomic store such as Redis with Lua.",
      "Decide the fail-open vs fail-closed behaviour explicitly.",
      "Always return 429 with Retry-After so clients can back off.",
    ],
    challenges: [
      {
        id: "tiered-plans",
        title: "Tiered plans and monthly quotas",
        level: "Beginner",
        description: "Add Free, Pro and Enterprise plans: each has a per-second burst limit and a monthly quota, and customers can see their usage.",
        requirements: [
          "Check both the short-term bucket and the monthly quota per request",
          "Store monthly usage durably, not only in Redis",
          "Add a usage API / dashboard for customers",
        ],
        hints: ["Aggregate usage from throttle/request events into a warehouse.", "Warn customers at 80% of quota."],
      },
      {
        id: "global-limits",
        title: "Global limits across regions",
        level: "Advanced",
        description: "The API now runs in 3 regions. A customer's limit of 1,000 req/s must hold globally, not per region.",
        requirements: [
          "Choose between a global counter and per-region allocations",
          "Explain how allowances rebalance as traffic shifts",
          "Describe behaviour during a cross-region network partition",
        ],
        hints: ["Give each region a share of the limit and rebalance every few seconds.", "Accepting small overuse is usually better than cross-region calls on every request."],
      },
      {
        id: "login-protection",
        title: "Login brute-force protection",
        level: "Intermediate",
        description: "Attackers try leaked passwords against many accounts. Add limits that stop them without locking out real users.",
        requirements: [
          "Limits per account, per IP, and per IP range",
          "Progressive delays or CAPTCHA instead of hard lockouts",
          "Alerting on credential-stuffing patterns",
        ],
        hints: ["Count failed attempts only.", "Locking accounts outright lets attackers lock out victims on purpose."],
      },
    ],
  },
];
