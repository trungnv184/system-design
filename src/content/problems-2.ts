import type { Topic } from "./types";

export const problemTopics2: Topic[] = [
  {
    id: "news-feed",
    category: "problems",
    title: "Design a News Feed (Facebook / X)",
    summary:
      "Users post, follow each other and scroll a personalised feed. The core challenge is fan-out: precompute feeds for normal users, merge celebrity posts at read time, and keep feed loads under 500ms.",
    level: "Advanced",
    minutes: 30,
    lesson: [
      {
        heading: "1. Clarify the requirements",
        paragraphs: [
          "A news feed sounds like one feature, but it hides a write-amplification problem. Pin down the scope before drawing anything, and make it clear which guarantees you are relaxing.",
        ],
        bullets: [
          "**Functional:** create a post (text, images, video); follow and unfollow users; view a home feed of posts from people you follow, newest or ranked first; paginate through the feed with infinite scroll.",
          "**Non-functional:** feed loads p99 < 500ms; high availability (a stale feed beats an error page); **eventual consistency** is acceptable, so a new post may take a few seconds to appear for followers; must handle accounts with tens of millions of followers.",
          "**Out of scope (say it explicitly):** comments, likes, notifications, ads, search, direct messages.",
        ],
      },
      {
        heading: "2. Back-of-the-envelope estimates",
        paragraphs: [
          "These numbers show that reads dominate and that naive fan-out to celebrity followers would be catastrophic.",
        ],
        table: {
          headers: ["Quantity", "Assumption", "Result"],
          rows: [
            ["Daily active users", "200M DAU", "≈ 2,300 feed users/sec on average"],
            ["Feed reads", "10 feed loads per user per day", "2B/day ≈ 23,000 reads/sec, ~100,000/sec peak"],
            ["Posts", "1 in 10 users posts once per day", "20M posts/day ≈ 230 writes/sec"],
            ["Fan-out writes", "Average 200 followers per poster", "20M × 200 = 4B feed inserts/day ≈ 46,000/sec"],
            ["Celebrity post", "One account with 50M followers", "50M inserts for a single post: minutes of work, so it can't be pushed"],
            ["Feed cache", "500 post IDs × 8 bytes per user", "200M × 4KB ≈ 800 GB of Redis, spread across a cluster"],
          ],
        },
        callout: {
          kind: "tip",
          text: "The celebrity row is what wins the interview. Once you show that one post would cause 50M writes, the hybrid fan-out design follows naturally.",
        },
      },
      {
        heading: "3. Core entities and API",
        paragraphs: [
          "Entities: **User**, **Post** (post_id, author_id, text, media_urls, created_at), **Follow** (follower_id, followee_id, created_at), and a derived **FeedItem** (user_id, post_id, score) that lives only in the feed cache.",
        ],
        code: {
          language: "http",
          content: `POST /posts
  body: { "text": "Hello", "mediaIds"?: ["m_123"] }
  201 → { "postId": "p_987" }

POST /users/{id}/follow          DELETE /users/{id}/follow

GET /feed?cursor=p_950&limit=20
  200 → { "posts": [...], "nextCursor": "p_901" }

POST /media/uploads              → presigned upload URL for images/video`,
        },
        callout: {
          kind: "warning",
          text: "Use cursor pagination, not offset. With offset, new posts arriving at the top shift every page, so users see duplicates. A cursor (the last post_id or score) is stable.",
        },
      },
      {
        heading: "4. Fan-out on write vs fan-out on read",
        paragraphs: [
          "There are two pure strategies, and the right answer is a combination of both.",
        ],
        bullets: [
          "**Fan-out on write (push):** when Alice posts, a worker looks up her followers and appends the post ID to each follower's feed list in Redis. Reading is a single cheap `LRANGE`. Writing costs one insert per follower.",
          "**Fan-out on read (pull):** store nothing per user. At read time, fetch the recent posts of everyone you follow and merge them. Writes are free, but a user following 1,000 accounts triggers 1,000 lookups per feed load.",
          "**Hybrid (the expected answer):** push for normal users (say, under 100k followers), and pull for celebrities. At read time the Feed Service takes the precomputed list and merges in recent posts from the few celebrities the user follows.",
        ],
        table: {
          headers: ["Strategy", "Read cost", "Write cost", "Freshness"],
          rows: [
            ["Push", "O(1) list read", "O(followers) per post", "Seconds (async workers)"],
            ["Pull", "O(followees) per load", "O(1)", "Instant"],
            ["Hybrid", "O(1) + O(celebrities followed)", "Bounded by threshold", "Seconds"],
          ],
        },
      },
      {
        heading: "5. Storage choices",
        bullets: [
          "**Post DB:** a wide-column or key-value store (Cassandra, DynamoDB) keyed by post_id, plus an index of `(author_id, created_at)` for author timelines. Posts are written once and read many times.",
          "**Follow graph:** a relational table with indexes on both `follower_id` and `followee_id`, sharded by user. The fan-out worker needs \"all followers of X\" and pages through it in batches of 1,000.",
          "**Feed cache:** a Redis list or sorted set per user, holding only the latest ~500 post IDs. Store IDs, not post bodies: an edited or deleted post then only needs fixing in one place.",
          "**Post cache:** post_id → post object, so hydrating 20 feed items is one multi-get.",
          "**Media:** images and video go straight to object storage through presigned URLs and are served from a CDN. The post stores only media URLs.",
        ],
      },
      {
        heading: "6. Ranking",
        paragraphs: [
          "A chronological feed is fine for a first design. Mention that real feeds rank: a **Ranking Service** takes ~500 candidate posts and scores them using features such as author affinity, post age, engagement so far and media type. It returns the top 20. Keep ranking out of the write path; it runs at read time on candidates that are already cached.",
        ],
        callout: {
          kind: "tip",
          text: "Separate candidate generation (the feed cache plus celebrity merge) from ranking (scoring and ordering). This split is how real systems work, and it lets you change ranking models without touching storage.",
        },
      },
      {
        heading: "7. Cold users and inactive users",
        paragraphs: [
          "Don't waste fan-out writes on users who haven't opened the app in 30 days. Skip them during fan-out, and rebuild their feed with a pull query the next time they log in. This can cut fan-out volume by 50% or more.",
        ],
      },
    ],
    architecture: {
      caption:
        "Posts flow through a queue to fan-out workers that fill per-user feed caches. The Feed Service reads that list, merges celebrity posts from the post cache, and ranks the result.",
      nodes: [
        { id: "client", kind: "mobile", label: "Mobile / Web App", x: 0, y: 280 },
        { id: "lb", kind: "lb", x: 260, y: 265 },
        { id: "cdn", kind: "cdn", label: "Media CDN", x: 0, y: 560 },
        { id: "media", kind: "storage", label: "Media Storage", x: 260, y: 560 },
        { id: "post", kind: "service", label: "Post Service", x: 520, y: 140 },
        { id: "feed", kind: "service", label: "Feed Service", x: 520, y: 420 },
        { id: "rank", kind: "service", label: "Ranking Service", x: 520, y: 560 },
        { id: "postdb", kind: "nosql", label: "Post DB", x: 780, y: 0 },
        { id: "events", kind: "queue", label: "New Post Events", x: 780, y: 140 },
        { id: "fanout", kind: "worker", label: "Fan-out Workers", x: 1040, y: 140 },
        { id: "graph", kind: "sql", label: "Follow Graph", x: 1040, y: 0 },
        { id: "feedcache", kind: "cache", label: "Feed Cache (IDs)", x: 780, y: 420 },
        { id: "postcache", kind: "cache", label: "Post Cache", x: 780, y: 560 },
      ],
      edges: [
        ["client", "lb", "API"],
        ["client", "media", "presigned PUT"],
        ["client", "cdn", "load media"],
        ["cdn", "media"],
        ["lb", "post", "POST /posts"],
        ["lb", "feed", "GET /feed"],
        ["post", "postdb", "store"],
        ["post", "events", "publish"],
        ["events", "fanout"],
        ["fanout", "graph", "followers"],
        ["fanout", "feedcache", "push post_id"],
        ["feed", "feedcache", "1. candidates"],
        ["feed", "postcache", "2. hydrate"],
        ["feed", "rank", "3. score"],
      ],
    },
    walkthrough: [
      { title: "Upload media first", detail: "If the post has a photo, the client requests a presigned URL and uploads directly to Media Storage. It gets back a media ID, so the post request itself stays small." },
      { title: "Create the post", detail: "`POST /posts` reaches the Post Service, which writes the post to the Post DB and returns 201 immediately. The author sees their own post at once (read-your-writes) because the client inserts it locally." },
      { title: "Publish an event", detail: "The Post Service publishes `PostCreated(post_id, author_id)` to the New Post Events queue. Fan-out is asynchronous, so a slow fan-out never delays the author." },
      { title: "Fan out to followers", detail: "A fan-out worker checks the author's follower count. Under the celebrity threshold, it pages through the Follow Graph in batches of 1,000 and runs `LPUSH` + `LTRIM 0 499` on each active follower's feed list. Celebrity posts are skipped." },
      { title: "Load the feed", detail: "`GET /feed` hits the Feed Service. It reads the user's precomputed list of post IDs from the Feed Cache, then adds the latest posts of any celebrities the user follows." },
      { title: "Hydrate", detail: "The Feed Service multi-gets the post objects from the Post Cache (falling back to the Post DB on a miss), dropping any deleted posts." },
      { title: "Rank and paginate", detail: "The Ranking Service scores the candidates and returns the top 20 with a `nextCursor`. Images and video in those posts load from the CDN." },
    ],
    cases: [
      { scenario: "A celebrity with 50M followers posts", handling: "No fan-out happens. Their post sits in the Post Cache under their author ID, and each follower's Feed Service call merges it in at read time. Cost is one extra lookup per celebrity followed." },
      { scenario: "A user follows someone new", handling: "Future posts arrive through fan-out. To fill the feed now, a backfill job inserts the new followee's last ~20 posts into the follower's feed list." },
      { scenario: "A user unfollows someone", handling: "Filter that author's posts at read time immediately, and let a lazy job remove them from the cached list. Removing them synchronously would mean scanning a 500-item list on every unfollow." },
      { scenario: "A post is deleted or edited", handling: "Because feeds store only IDs, deleting the post object (and its cache entry) is enough. Hydration drops missing posts, and edits show up automatically." },
      { scenario: "Feed cache is lost for a user (eviction or Redis failure)", handling: "Rebuild on demand with a pull query: fetch recent posts from followees, rank, and repopulate the cache. It's slower (~1s) but correct." },
      { scenario: "Fan-out queue backs up during a traffic spike", handling: "Posts still save successfully; feeds are just delayed. Autoscale the workers based on queue lag, and process recent posts first." },
      { scenario: "A user scrolls past the 500 cached items", handling: "Fall back to fan-out on read for older pages, querying author timelines with `created_at < cursor`. Very few users scroll that far." },
      { scenario: "A normal account suddenly goes viral and crosses the threshold", handling: "Re-classify the account as a celebrity when its follower count crosses the threshold. Earlier posts are already fanned out; new ones use the pull path." },
    ],
    tradeoffs: [
      { option: "Fan-out on write", pros: "Very fast, predictable reads", cons: "Huge write amplification for popular authors; wasted work for inactive followers" },
      { option: "Fan-out on read", pros: "Cheap writes; always fresh", cons: "Slow, expensive reads for users who follow many accounts" },
      { option: "Hybrid push/pull", pros: "Bounded write cost and fast reads", cons: "Two code paths; merge logic and a threshold to tune" },
      { option: "Chronological vs ranked", pros: "Chronological is simple and transparent", cons: "Ranking improves engagement but adds a model, features and latency" },
    ],
    interviewQuestions: [
      { question: "Why store post IDs in the feed cache instead of full posts?", answer: "IDs are 8 bytes versus ~1KB per post, so the cache is 100× smaller. Edits and deletes only need to update one canonical copy instead of millions of feed copies." },
      { question: "How do you choose the celebrity threshold?", answer: "Pick the follower count where the fan-out cost of one post (followers × insert cost) exceeds the read-time merge cost across all their followers. 10k–1M is typical, and it's tuned using real traffic." },
      { question: "How do you keep the feed consistent when the fan-out is asynchronous?", answer: "You don't need strong consistency. A delay of a few seconds is acceptable. The author's own posts are inserted client-side, so they get read-your-writes behaviour where it matters." },
      { question: "How does pagination work across precomputed and merged items?", answer: "Use a score-based cursor (timestamp or rank score plus post_id as a tie-breaker). Each page returns items with score < cursor from both sources, merged and truncated to the page size." },
      { question: "How would you scale to 1B DAU?", answer: "Shard the feed cache and follow graph by user_id, run fan-out workers per shard, skip inactive users, and serve media via CDN. The design is already horizontally partitioned; mostly you add capacity." },
    ],
    keyTakeaways: [
      "Do the celebrity math out loud: one post to 50M followers forces the hybrid design.",
      "Push for normal users, pull for celebrities, merge at read time.",
      "Feed caches hold IDs only; hydrate from a post cache.",
      "Use cursor pagination and asynchronous fan-out through a queue.",
      "Split candidate generation from ranking.",
    ],
    challenges: [
      {
        id: "likes-comments",
        title: "Likes and comment counts at scale",
        level: "Intermediate",
        description: "Show like and comment counts on every feed item, including posts that get 1M likes in an hour, without hammering the Post DB.",
        requirements: [
          "A Like Service that records (user, post) uniquely",
          "Counter aggregation that avoids a single hot row per viral post",
          "Feed hydration reads counts from a cache, not from COUNT(*) queries",
        ],
        hints: ["Shard the counter: N sub-counters per post, summed on read.", "Flush aggregated counts from a stream processor every few seconds."],
      },
      {
        id: "notifications",
        title: "Push notifications for close friends",
        level: "Intermediate",
        description: "Notify users within seconds when a close friend posts, while respecting quiet hours and per-user rate limits.",
        requirements: [
          "Reuse the New Post Events queue as the trigger",
          "A Notification Service with user preferences and rate limits",
          "Delivery via APNs / FCM with retries",
        ],
        hints: ["Batch notifications per user to avoid spam.", "Store a dedupe key so retries don't notify twice."],
      },
      {
        id: "ml-ranking",
        title: "Machine-learned ranking",
        level: "Advanced",
        description: "Replace chronological order with a model that predicts engagement, using features such as author affinity and post freshness.",
        requirements: [
          "A feature store fed by engagement events",
          "An offline training pipeline from a data warehouse",
          "The Ranking Service scores ~500 candidates in < 50ms",
        ],
        hints: ["Precompute heavy features offline; compute only cheap ones at request time.", "Log the features used for each impression so training data matches serving."],
      },
      {
        id: "content-moderation",
        title: "Content moderation pipeline",
        level: "Advanced",
        description: "Detect spam, hate speech and unsafe images before posts are widely distributed, and remove violating posts from every feed quickly.",
        requirements: [
          "Synchronous lightweight checks before the post is accepted",
          "An asynchronous ML / human review queue",
          "A takedown that hides the post from all feeds within a minute",
        ],
        hints: ["Delay fan-out for low-trust authors until classification finishes.", "Because feeds store IDs, a takedown only has to mark the post object."],
      },
    ],
  },
  {
    id: "ride-hailing",
    category: "problems",
    title: "Design a Ride-Hailing App (Uber / Grab)",
    summary:
      "Riders request trips and the system matches them to a nearby driver in seconds. The hard parts are ingesting ~250k location updates per second, geo queries, and never assigning one driver to two riders.",
    level: "Advanced",
    minutes: 30,
    lesson: [
      {
        heading: "1. Clarify the requirements",
        bullets: [
          "**Functional:** riders see a fare estimate and request a ride; the system matches a nearby available driver; drivers accept or decline; both sides see live location during the trip; trips end with payment.",
          "**Non-functional:** match within ~10s (p99 < 1 minute); **a driver must never be assigned two trips at once** (strong consistency at the point of assignment); live locations can be slightly stale (eventual consistency is fine); highly available in every city.",
          "**Out of scope:** ratings, scheduled rides, pooling and shared rides, driver onboarding.",
        ],
      },
      {
        heading: "2. Back-of-the-envelope estimates",
        table: {
          headers: ["Quantity", "Assumption", "Result"],
          rows: [
            ["Active drivers", "1M online at peak", "-"],
            ["Location updates", "Every 4 seconds per driver", "1M / 4 = 250,000 writes/sec"],
            ["Update size", "driver_id, lat, lng, heading, ts ≈ 50 bytes", "≈ 12.5 MB/sec of ingest"],
            ["Ride requests", "20M trips/day", "≈ 230 requests/sec, ~1,000/sec peak"],
            ["Geo query", "Each request searches drivers within ~3km", "~1,000 geo queries/sec: easy for an in-memory index"],
          ],
        },
        callout: {
          kind: "tip",
          text: "The asymmetry is the insight: location writes outnumber ride requests by more than 200×. So locations must live in memory (Redis Geo or an in-process index), never as one SQL row update per ping.",
        },
      },
      {
        heading: "3. Core entities and API",
        paragraphs: [
          "Entities: **Rider**, **Driver** (status: offline / available / offered / on_trip), **DriverLocation** (ephemeral, in memory), **Trip** (trip_id, rider_id, driver_id, pickup, dropoff, state, fare), **FareQuote** (quote_id, price, surge multiplier, expires_at).",
        ],
        code: {
          language: "http",
          content: `POST /fares            { pickup, dropoff }  → { quoteId, price, surge, expiresAt }
POST /trips            { quoteId }          → { tripId, state: "MATCHING" }
GET  /trips/{id}                            → state, driver, live ETA

# Driver app keeps a WebSocket open
→ { type: "location", lat, lng, heading }   every 4s
← { type: "offer", tripId, pickup, expiresIn: 10 }
→ { type: "accept", tripId }`,
        },
      },
      {
        heading: "4. Location ingestion and the geo index",
        paragraphs: [
          "Drivers keep a persistent WebSocket to a **Driver Gateway**. Each ping goes to the **Location Service**, which overwrites the driver's position in a geo index. Only the latest point matters for matching, so we update in place instead of appending.",
        ],
        bullets: [
          "**Redis Geo** (`GEOADD`, `GEOSEARCH`): stores points in a sorted set using a geohash score. Shard it by city or region so each shard handles a bounded load.",
          "**Geohash / S2 cells:** divide the map into cells. A query reads the rider's cell plus its 8 neighbours. Cell size is chosen so each query returns tens of drivers, not thousands.",
          "**Quadtree in memory:** adapts to density (downtown cells split finer). Good, but you have to build replication yourself.",
          "Each ping is also published to a **Location Events** stream for trip tracking, ETA models and surge pricing. Raw history goes to cheap storage, never to the hot index.",
        ],
      },
      {
        heading: "5. Matching and driver locking",
        paragraphs: [
          "The **Matching Service** finds the nearest available drivers with a geo query, ranks them by ETA (not straight-line distance, because rivers and one-way streets matter), and offers the trip to the best one.",
          "To guarantee one driver is never offered two trips, take a short **lease** on the driver before sending the offer: `SET driver_lock:{id} {tripId} NX PX 10000`. If the SET fails, another trip holds the driver, so try the next candidate. If the driver declines or the 10s TTL expires, the lock releases itself automatically.",
        ],
        callout: {
          kind: "warning",
          text: "Don't rely on the geo index's \"available\" flag alone. Two matchers can read the same driver as available in the same millisecond. The atomic NX lock is what actually prevents double assignment.",
        },
      },
      {
        heading: "6. The trip state machine",
        paragraphs: [
          "The trip is the durable source of truth, stored in a relational database with transactions. Every transition is a conditional update, for example `UPDATE trips SET state='ACCEPTED', driver_id=? WHERE id=? AND state='MATCHING'`, so duplicate or late messages cannot corrupt the state.",
        ],
        table: {
          headers: ["State", "Entered when", "Next states"],
          rows: [
            ["MATCHING", "Rider confirms the quote", "DRIVER_ASSIGNED, CANCELLED, NO_DRIVERS"],
            ["DRIVER_ASSIGNED", "Driver accepts the offer", "ARRIVED, CANCELLED"],
            ["ARRIVED", "Driver reaches pickup", "IN_PROGRESS, CANCELLED"],
            ["IN_PROGRESS", "Rider is picked up", "COMPLETED"],
            ["COMPLETED", "Dropoff confirmed", "(payment is charged asynchronously)"],
          ],
        },
      },
      {
        heading: "7. Pricing, surge and ETA",
        bullets: [
          "**ETA Service:** a routing graph (road network with live traffic speeds) gives pickup ETA for matching and trip ETA for fares. Results are cached per cell pair for a few seconds.",
          "**Pricing Service:** base fare + per-km + per-minute, multiplied by the surge factor. It returns a quote with a short expiry so the price the rider saw is the price they pay.",
          "**Surge:** a stream processor counts open requests versus available drivers per geo cell over a sliding 1–2 minute window and publishes a multiplier per cell. It is eventually consistent by design.",
        ],
      },
    ],
    architecture: {
      caption:
        "Driver pings flow left-to-right along the top into an in-memory geo index. Rider requests flow along the bottom into the trip state machine. The Matching Service connects the two with an atomic driver lock.",
      nodes: [
        { id: "driver", kind: "mobile", label: "Driver App", x: 0, y: 0 },
        { id: "wsgw", kind: "websocket", label: "Driver Gateway (WS)", x: 260, y: 0 },
        { id: "location", kind: "service", label: "Location Service", x: 520, y: 0 },
        { id: "geo", kind: "cache", label: "Geo Index (Redis)", x: 780, y: 0 },
        { id: "locevents", kind: "queue", label: "Location Events", x: 780, y: 140 },
        { id: "surge", kind: "stream", label: "Surge Calculator", x: 1040, y: 140 },
        { id: "rider", kind: "mobile", label: "Rider App", x: 0, y: 420 },
        { id: "gateway", kind: "gateway", x: 260, y: 420 },
        { id: "trip", kind: "service", label: "Trip Service", x: 520, y: 420 },
        { id: "tripdb", kind: "sql", label: "Trip DB", x: 520, y: 560 },
        { id: "matching", kind: "service", label: "Matching Service", x: 520, y: 280 },
        { id: "lock", kind: "cache", label: "Driver Locks (NX)", x: 780, y: 280 },
        { id: "pricing", kind: "service", label: "Pricing Service", x: 780, y: 420 },
        { id: "eta", kind: "service", label: "ETA / Routing", x: 1040, y: 420 },
      ],
      edges: [
        ["driver", "wsgw", "GPS every 4s"],
        ["wsgw", "location"],
        ["location", "geo", "GEOADD"],
        ["location", "locevents", "publish"],
        ["locevents", "surge"],
        ["surge", "pricing", "multipliers"],
        ["rider", "gateway", "request ride"],
        ["gateway", "trip"],
        ["trip", "tripdb", "state machine"],
        ["trip", "pricing", "quote"],
        ["trip", "matching", "find driver"],
        ["matching", "geo", "GEOSEARCH"],
        ["matching", "lock", "SET NX PX"],
        ["matching", "wsgw", "send offer"],
        ["matching", "eta", "pickup ETA"],
        ["pricing", "eta", "trip ETA"],
      ],
    },
    walkthrough: [
      { title: "Drivers stream locations", detail: "Every 4 seconds each driver app sends its position over a WebSocket. The Location Service overwrites the driver's point in the geo index (sharded by city) and publishes the ping to the Location Events stream." },
      { title: "Rider asks for a price", detail: "`POST /fares` goes to the Pricing Service, which calls the ETA service for distance and duration, applies the current surge multiplier for the pickup cell, and returns a quote valid for 2 minutes." },
      { title: "Rider requests the trip", detail: "`POST /trips` with the quote ID creates a Trip row in state MATCHING inside a transaction, then hands off to the Matching Service." },
      { title: "Find candidates", detail: "The Matching Service runs `GEOSEARCH` within 3km of the pickup, filters to available drivers, and ranks them by pickup ETA." },
      { title: "Lock and offer", detail: "For the best candidate it runs `SET driver_lock:{id} NX PX 10000`. If that succeeds, it sends the offer through the driver's WebSocket gateway. If it fails, it moves to the next candidate." },
      { title: "Driver accepts", detail: "The accept message triggers a conditional update `MATCHING → DRIVER_ASSIGNED` on the Trip row. The rider is notified and starts receiving the driver's live location." },
      { title: "Trip completes", detail: "State moves through ARRIVED and IN_PROGRESS to COMPLETED. The final fare is computed from the quote plus actual distance, and payment is charged asynchronously." },
    ],
    cases: [
      { scenario: "Two riders' requests target the same driver at the same moment", handling: "Only one `SET NX` succeeds. The other matcher sees the lock and offers the trip to its next candidate. No double assignment is possible." },
      { scenario: "Driver ignores the offer", handling: "The 10s lock TTL expires, the offer is withdrawn, and matching moves on to the next candidate with the search radius slowly widening." },
      { scenario: "No drivers nearby", handling: "Expand the radius in steps (3km → 5km → 8km). After ~60s, move the trip to NO_DRIVERS and tell the rider. Surge picks up the imbalance for that cell." },
      { scenario: "Driver's phone loses connectivity mid-trip", handling: "The trip continues in the database. The app buffers GPS points and uploads them on reconnect, so the fare is computed from the full path. Riders see the last known position." },
      { scenario: "Stale location in the geo index", handling: "Each entry carries a timestamp. Drivers silent for more than 30s are filtered out of search results and removed by a sweeper." },
      { scenario: "Rider cancels while the driver is accepting", handling: "Both actions are conditional updates on the Trip row; whichever commits first wins. The loser gets a clear response such as \"trip already cancelled\"." },
      { scenario: "Duplicate accept messages (client retries)", handling: "The conditional `WHERE state='MATCHING'` update makes accepts idempotent. A second accept changes nothing and returns the current state." },
      { scenario: "A geo shard (one city) fails", handling: "Promote its replica. Because locations refresh every 4s, a freshly started empty shard repopulates itself within seconds, even without a replica." },
    ],
    tradeoffs: [
      { option: "Redis Geo", pros: "Simple commands, fast, replicated", cons: "One sorted set per shard can get hot in dense cities; fixed-precision geohash" },
      { option: "In-memory quadtree / S2", pros: "Adapts to density; very fast in-process queries", cons: "You build sharding, replication and recovery yourself" },
      { option: "Offer to one driver at a time", pros: "Fair and simple; no wasted driver attention", cons: "Slower matching when drivers decline" },
      { option: "Broadcast to several drivers", pros: "Faster acceptance", cons: "Needs first-accept-wins locking; annoys drivers who lose the race" },
    ],
    interviewQuestions: [
      { question: "Why not store driver locations in PostgreSQL?", answer: "250k row updates per second with geo indexes would overwhelm a relational database, and the data is only useful for a few seconds. An in-memory geo index overwritten in place fits the access pattern." },
      { question: "How do you prevent a driver being matched twice?", answer: "An atomic lease (Redis SET NX with a TTL) taken before the offer, followed by a conditional state transition on the trip in the database. The lease handles the race; the database is the durable truth." },
      { question: "How would you shard the location data?", answer: "By geography: city or region, or S2 cells grouped into shards. Queries are local (riders only need nearby drivers), so a query almost never crosses shards." },
      { question: "How is surge pricing computed?", answer: "A stream processor compares demand (open requests) and supply (available drivers) per geo cell over a sliding window and publishes multipliers that the Pricing Service applies to quotes." },
      { question: "How do you compute an accurate ETA?", answer: "Run shortest-path search over a road graph weighted by live traffic speeds derived from driver pings, with caching of common cell-to-cell results. Straight-line distance is only a pre-filter." },
    ],
    keyTakeaways: [
      "Location pings outnumber ride requests 200:1, so keep them in memory and overwrite in place.",
      "Geo index sharded by city; query the rider's cell plus its neighbours.",
      "An atomic lock with a TTL prevents double-assigning a driver.",
      "Make the trip an explicit state machine with conditional updates.",
      "Surge and ETA come from the same location stream, and both are eventually consistent.",
    ],
    challenges: [
      {
        id: "ride-pooling",
        title: "Shared rides (pooling)",
        level: "Advanced",
        description: "Let two or three riders going the same way share one car. A new request may join a trip that is already in progress.",
        requirements: [
          "A matching step that checks detour limits for existing riders",
          "A trip model that supports multiple pickups and dropoffs",
          "Per-rider fare splitting in the Pricing Service",
        ],
        hints: ["Model a pooled trip as an ordered list of stops.", "Cap the extra time for existing riders (e.g. +8 minutes)."],
      },
      {
        id: "payments",
        title: "Payments and driver payouts",
        level: "Intermediate",
        description: "Charge riders when trips complete and pay drivers weekly, safely under retries and payment-provider timeouts.",
        requirements: [
          "A Payment Service with idempotency keys per trip",
          "A double-entry ledger for rider charges, fees and driver earnings",
          "An asynchronous charge triggered by TripCompleted events",
        ],
        hints: ["Never charge inside the trip transaction; react to an event.", "A failed charge marks the rider's account as owing, without blocking the driver payout."],
      },
      {
        id: "safety-share",
        title: "Live trip sharing and safety alerts",
        level: "Intermediate",
        description: "Riders can share a live trip link with family, and the system raises an alert if a car stops unexpectedly for a long time.",
        requirements: [
          "A public share link backed by the location stream",
          "A stream processor detecting anomalies (long stop, route deviation)",
          "An alert path to a safety team and the rider",
        ],
        hints: ["Share links use a random token, not the trip ID.", "Compare live progress to the planned route from the ETA service."],
      },
      {
        id: "food-delivery",
        title: "Food delivery on the same platform",
        level: "Advanced",
        description: "Reuse the driver fleet for food orders: order from a restaurant, wait for preparation, then dispatch a driver.",
        requirements: [
          "An Order Service and restaurant-facing app",
          "Dispatch timed to the estimated food-ready time",
          "Reuse the geo index, locks and ETA from the foundation",
        ],
        hints: ["Dispatch so the driver arrives when the food is ready, not when the order is placed.", "A driver lock now covers either a trip or a delivery."],
      },
    ],
  },
  {
    id: "video-streaming",
    category: "problems",
    title: "Design a Video Platform (YouTube / Netflix)",
    summary:
      "Creators upload large videos, which are transcoded into many resolutions and streamed worldwide with adaptive bitrate. The CDN carries the bandwidth; the backend handles uploads, metadata and view counts.",
    level: "Intermediate",
    minutes: 28,
    lesson: [
      {
        heading: "1. Clarify the requirements",
        bullets: [
          "**Functional:** upload videos (up to several GB); watch videos with smooth playback on any network; see video title, description and view count; get a list of recommended videos.",
          "**Non-functional:** playback starts in < 2s and rarely rebuffers; uploads are resumable; high availability for watching (uploads can tolerate delays); view counts can lag by minutes; global audience.",
          "**Out of scope:** live streaming, comments, monetisation and ads, DRM details.",
        ],
      },
      {
        heading: "2. Back-of-the-envelope estimates",
        table: {
          headers: ["Quantity", "Assumption", "Result"],
          rows: [
            ["Uploads", "500 hours of video per minute", "≈ 720,000 hours/day"],
            ["Raw storage", "1 hour ≈ 2 GB raw", "≈ 1.4 PB/day of originals"],
            ["Transcoded storage", "~6 renditions, ~1.5× raw in total", "≈ 2 PB/day more, so object storage is the only option"],
            ["Views", "1B views/day", "≈ 11,500 views/sec"],
            ["Egress", "Average 5 Mbps stream, 20M concurrent viewers", "≈ 100 Tbps, served almost entirely by CDNs"],
          ],
        },
        callout: {
          kind: "tip",
          text: "Point out that the bandwidth number makes the CDN the most important component in this design. Your origin servers should serve only the CDN, never viewers directly.",
        },
      },
      {
        heading: "3. Core entities and API",
        paragraphs: [
          "Entities: **Video** (video_id, owner, title, description, status, duration, renditions), **UploadSession** (upload_id, parts, status), **ViewEvent** (video_id, user_id, watch_seconds, ts).",
        ],
        code: {
          language: "http",
          content: `POST /videos                     { title, sizeBytes }
  → { videoId, uploadId, partUrls: [presigned PUT URLs, 100 MB each] }
POST /videos/{id}/complete       { parts: [{ partNumber, etag }] }
GET  /videos/{id}                → metadata + manifestUrl (when status = READY)
GET  /recommendations?videoId=…  → [videoIds]
POST /views                      { videoId, watchSeconds }   (player heartbeat)`,
        },
      },
      {
        heading: "4. Upload: presigned multipart",
        paragraphs: [
          "A 5 GB file must never stream through your API servers. The Upload API creates a multipart upload and returns presigned URLs. The client uploads parts **directly to object storage** in parallel and retries any failed part, which makes uploads resumable. When all parts are done, the client calls `complete`, the object is assembled, and a storage event starts processing.",
        ],
      },
      {
        heading: "5. The transcoding pipeline",
        bullets: [
          "**Split:** cut the original into ~4-second segments at keyframes, so a 2-hour movie becomes ~1,800 independent jobs.",
          "**Transcode in parallel:** a worker pool encodes each segment into a ladder of renditions (e.g. 240p to 4K, in H.264 / VP9 / AV1). Parallelism turns a 2-hour encode into minutes.",
          "**Package:** write HLS/DASH segments plus manifests (playlists listing every rendition and segment) into the processed bucket.",
          "**Publish:** update the video's status `PROCESSING → READY` in the metadata DB. Generate thumbnails along the way.",
        ],
        callout: {
          kind: "warning",
          text: "Make every transcode job idempotent (output path derived from video_id + segment + rendition). Workers die, and jobs get retried. Re-running a job should overwrite the same output, never create duplicates.",
        },
      },
      {
        heading: "6. Playback: adaptive bitrate and the CDN",
        paragraphs: [
          "The player fetches the manifest, then requests segments one at a time from the CDN. It measures download speed and buffer level and **switches renditions between segments**: 1080p on Wi-Fi, dropping to 480p in a tunnel. This is adaptive bitrate (ABR) streaming, and it is why the video is cut into short segments.",
          "Popular videos stay hot in CDN edge caches worldwide. Long-tail videos are fetched from the origin (the processed bucket) on a miss. Some platforms (like Netflix Open Connect) pre-position popular titles onto ISP-hosted caches overnight.",
        ],
      },
      {
        heading: "7. View counts and recommendations",
        paragraphs: [
          "Players send periodic heartbeats to `POST /views`. These go into a **View Events** queue. A stream processor counts qualified views (for example, watched more than 30s), filters bots, and updates the counters in batches. Never run `UPDATE videos SET views = views + 1` per view; a viral video would create a hot row.",
          "Watch history lands in a data warehouse, where offline jobs train recommendation models. The **Recommendation Service** serves precomputed candidate lists, then personalises them with light ranking at request time.",
        ],
      },
    ],
    architecture: {
      caption:
        "Uploads go straight to raw storage, fan out to a parallel transcoding pipeline, and land as HLS segments served by the CDN. Viewers only talk to the Playback API for metadata.",
      nodes: [
        { id: "creator", kind: "client", label: "Creator", x: 0, y: 0 },
        { id: "upload", kind: "service", label: "Upload API", x: 260, y: 0 },
        { id: "raw", kind: "storage", label: "Raw Video Bucket", x: 520, y: -140 },
        { id: "meta", kind: "sql", label: "Video Metadata DB", x: 520, y: 140 },
        { id: "tqueue", kind: "queue", label: "Transcode Jobs", x: 780, y: -140 },
        { id: "transcoder", kind: "worker", label: "Transcoders", x: 1040, y: -140 },
        { id: "processed", kind: "storage", label: "HLS Segments", x: 1040, y: 140 },
        { id: "viewer", kind: "client", label: "Viewer", x: 0, y: 420 },
        { id: "playback", kind: "service", label: "Playback API", x: 260, y: 420 },
        { id: "rec", kind: "service", label: "Recommendations", x: 520, y: 280 },
        { id: "cdn", kind: "cdn", x: 520, y: 560 },
        { id: "views", kind: "queue", label: "View Events", x: 260, y: 560 },
        { id: "counter", kind: "stream", label: "View Counter", x: 260, y: 700 },
        { id: "dwh", kind: "warehouse", label: "Watch History", x: 520, y: 700 },
      ],
      edges: [
        ["creator", "upload", "init upload"],
        ["creator", "raw", "PUT parts"],
        ["upload", "meta", "create video"],
        ["raw", "tqueue", "upload complete"],
        ["tqueue", "transcoder"],
        ["transcoder", "processed", "segments"],
        ["transcoder", "meta", "status READY"],
        ["viewer", "playback", "metadata"],
        ["viewer", "cdn", "stream segments"],
        ["cdn", "processed", "cache miss"],
        ["playback", "meta"],
        ["playback", "rec"],
        ["playback", "views", "heartbeats"],
        ["views", "counter"],
        ["counter", "dwh", "batched counts"],
      ],
    },
    walkthrough: [
      { title: "Start an upload", detail: "The creator calls `POST /videos`. The Upload API creates a Video row with status UPLOADING and returns presigned URLs for each 100 MB part." },
      { title: "Upload parts directly", detail: "The client PUTs parts straight to the Raw Video Bucket in parallel, retrying individual parts on failure. Then it calls `complete`." },
      { title: "Queue transcoding", detail: "The storage completion event enqueues a job. A splitter cuts the video into ~4s segments and enqueues one job per (segment, rendition)." },
      { title: "Transcode in parallel", detail: "Hundreds of workers encode segments concurrently and write HLS segments and manifests to the processed bucket." },
      { title: "Mark as ready", detail: "When every job for the video has finished, the status in the metadata DB flips to READY and the video becomes watchable." },
      { title: "Watch", detail: "The viewer gets metadata and the manifest URL from the Playback API, then streams segments from the CDN, switching quality as bandwidth changes." },
      { title: "Count views", detail: "Player heartbeats go into the View Events queue. The View Counter aggregates them and writes batched counts plus watch history to the warehouse, which also feeds recommendations." },
    ],
    cases: [
      { scenario: "Upload interrupted at 80%", handling: "Completed parts are already stored. The client asks which parts exist (list parts) and resumes from the missing ones. Abandoned multipart uploads are cleaned up after 7 days." },
      { scenario: "A transcoder crashes mid-job", handling: "The job's visibility timeout expires and another worker picks it up. Outputs are written to deterministic paths, so the retry simply overwrites." },
      { scenario: "Corrupt or unsupported file", handling: "Validation (ffprobe) runs first. The video moves to FAILED with a reason, and the creator is notified instead of jobs retrying forever." },
      { scenario: "A video goes viral minutes after publishing", handling: "The CDN caches its segments at the edge after the first requests. Use request coalescing at the CDN so a thousand simultaneous misses cause one origin fetch." },
      { scenario: "Viewer on a slow 3G connection", handling: "ABR picks the 240p/360p rendition and keeps the buffer full. Short segments let the player react within seconds." },
      { scenario: "Bots inflating view counts", handling: "The stream processor applies rules (minimum watch time, rate per IP/device, known bot signatures) before counting. Raw events are kept so counts can be re-audited." },
      { scenario: "Creator deletes or makes a video private", handling: "Metadata status changes immediately and the Playback API stops issuing manifests. Signed, short-lived CDN URLs stop existing links from working; segments are deleted later." },
      { scenario: "Metadata DB overloaded by views of a hot video", handling: "Serve video metadata from a cache, with the view count updated every few minutes. The DB only sees cache misses and batched counter writes." },
    ],
    tradeoffs: [
      { option: "Transcode all renditions up front", pros: "Instant playback in any quality", cons: "Expensive for long-tail videos nobody watches" },
      { option: "Transcode on demand for unpopular videos", pros: "Large compute and storage savings", cons: "First viewer of a rare rendition waits; more complex" },
      { option: "HLS vs DASH", pros: "HLS plays natively on Apple devices; DASH is an open standard", cons: "Supporting both means two manifest types (CMAF can share segments)" },
      { option: "Commercial CDN vs own edge caches", pros: "Commercial: zero setup, global reach", cons: "At huge scale, own edge appliances inside ISPs are much cheaper per GB" },
    ],
    interviewQuestions: [
      { question: "Why split a video into segments before transcoding?", answer: "Segments can be encoded in parallel across many machines, so a long video finishes in minutes instead of hours. The same segments also enable adaptive bitrate switching during playback." },
      { question: "How does adaptive bitrate streaming work?", answer: "The manifest lists the same content at several bitrates, cut into aligned short segments. The player measures throughput and buffer level and chooses which rendition to fetch for each next segment." },
      { question: "Why do uploads go directly to object storage?", answer: "API servers would spend all their bandwidth and memory proxying gigabytes. Presigned multipart URLs let clients upload in parallel and resume, while the API only handles small control requests." },
      { question: "How do you count views for a video with 10M views per hour?", answer: "Send events to a queue, aggregate in a stream processor, and write batched increments, possibly sharded counters. Never increment a single database row per view." },
      { question: "What does the origin need to handle if the CDN does its job?", answer: "Only cache misses: long-tail videos and the first requests for new popular ones. With a 95%+ CDN hit ratio, origin egress is a small fraction of total traffic." },
    ],
    keyTakeaways: [
      "Bandwidth dominates: the CDN is the system, and the origin feeds the CDN.",
      "Presigned multipart uploads give resumable uploads that bypass API servers.",
      "Segment-level parallel transcoding into an ABR ladder (HLS/DASH).",
      "Idempotent jobs with deterministic outputs survive worker crashes.",
      "Aggregate view counts in a stream; never use a hot row per view.",
    ],
    challenges: [
      {
        id: "live-streaming",
        title: "Live streaming",
        level: "Advanced",
        description: "Let creators broadcast live to millions with under 10 seconds of delay, reusing the segment and CDN design.",
        requirements: [
          "An ingest service receiving RTMP/SRT from the broadcaster",
          "Real-time transcoding into a small rendition ladder",
          "Short-segment HLS with a rolling manifest via the CDN",
        ],
        hints: ["Use 1–2s segments (or LL-HLS) to cut latency.", "Record the live stream so it becomes a normal VOD video afterwards."],
      },
      {
        id: "resume-watching",
        title: "Continue watching across devices",
        level: "Beginner",
        description: "Remember where each user stopped in every video and resume on any device.",
        requirements: [
          "Store (user_id, video_id) → position from player heartbeats",
          "A low-latency read when playback starts",
          "A \"Continue watching\" row in the home page",
        ],
        hints: ["A key-value store fits; write the position every ~10s.", "Last write wins is acceptable."],
      },
      {
        id: "copyright-detection",
        title: "Copyright detection (Content ID)",
        level: "Advanced",
        description: "Detect uploads that contain copyrighted audio or video and apply the owner's policy (block, monetise, track).",
        requirements: [
          "A fingerprinting step in the transcoding pipeline",
          "A fingerprint index searchable by similarity",
          "Policy enforcement before the video is published",
        ],
        hints: ["Audio fingerprints use spectrogram landmarks; video uses perceptual hashes per frame.", "Match asynchronously and update status before READY."],
      },
      {
        id: "comments-realtime",
        title: "Comments with live updates",
        level: "Intermediate",
        description: "Add threaded comments to videos, ordered by top or newest, with new comments appearing live for viewers of popular videos.",
        requirements: [
          "A Comment Service and store partitioned by video_id",
          "Cursor pagination for top and newest orderings",
          "A real-time channel (SSE/WebSocket) for new comments",
        ],
        hints: ["Precompute the \"top\" ordering periodically.", "For huge live audiences, sample which comments to push."],
      },
    ],
  },
  {
    id: "web-crawler",
    category: "problems",
    title: "Design a Web Crawler",
    summary:
      "Fetch a billion pages politely and reliably: a URL frontier that respects per-domain rate limits and robots.txt, DNS caching, duplicate detection with Bloom filters and content hashes, and scheduled recrawls.",
    level: "Intermediate",
    minutes: 26,
    lesson: [
      {
        heading: "1. Clarify the requirements",
        bullets: [
          "**Functional:** start from seed URLs; fetch pages; extract links and add new ones; store page content for a downstream indexer; recrawl pages periodically to pick up changes.",
          "**Non-functional:** crawl 1B pages in about 5 days; be **polite** (respect robots.txt and never overload one site); robust to bad HTML, traps and timeouts; resumable after crashes; horizontally scalable.",
          "**Out of scope:** indexing and ranking for search, rendering JavaScript-heavy pages (mention it as an extension), images and video.",
        ],
      },
      {
        heading: "2. Back-of-the-envelope estimates",
        table: {
          headers: ["Quantity", "Assumption", "Result"],
          rows: [
            ["Pages", "1B pages in 5 days", "1B / (5 × 86,400) ≈ 2,300 pages/sec"],
            ["Page size", "~100 KB average HTML", "≈ 230 MB/sec ≈ 1.8 Gbps of download"],
            ["Storage", "1B × 100 KB (compressed ~25 KB)", "≈ 100 TB raw, ~25 TB compressed"],
            ["Fetch time", "~1s per fetch (network-bound)", "~2,300 concurrent fetches, e.g. 50 machines × 50 async connections"],
            ["URL-seen set", "~10B URLs discovered, 1% false positives", "Bloom filter ≈ 12 GB (vs ~1 TB as a plain hash set)"],
          ],
        },
        callout: {
          kind: "tip",
          text: "Crawling is I/O-bound, not CPU-bound. Say that fetchers use asynchronous I/O with hundreds of open connections each, which is why 50 machines are enough.",
        },
      },
      {
        heading: "3. Core entities and interfaces",
        paragraphs: [
          "Entities: **UrlRecord** (url, url_hash, domain, last_crawled, next_crawl, content_hash, status), **FetchedPage** (url, http_status, headers, body location), **DomainState** (domain, robots rules, crawl delay, next_allowed_fetch_time). There is no public API; the components talk through queues.",
        ],
        code: {
          language: "text",
          content: `frontier.enqueue(url, priority)
frontier.next() → url            # only returns URLs whose domain is allowed now
fetcher.fetch(url) → page        # checks robots.txt + DNS cache first
parser.parse(page) → links[], text
urlFilter.accept(link) → bool    # normalise, scope, Bloom-filter dedupe`,
        },
      },
      {
        heading: "4. The URL frontier and politeness",
        paragraphs: [
          "The frontier is not a single FIFO queue. If it were, a page with 500 links to the same site would make us hit that site 500 times in a row. A common design (from the Mercator crawler) uses two layers:",
        ],
        bullets: [
          "**Front queues for priority:** URLs are placed into priority buckets based on page importance (PageRank, domain authority, change frequency). Higher-priority buckets are drained more often.",
          "**Back queues for politeness:** each back queue holds URLs from **one domain only**. A heap records the earliest time each domain may be fetched again (for example, 1 request per second, or the robots.txt `Crawl-delay`).",
          "Fetchers ask the frontier for work; the frontier pops the domain whose next allowed time has passed. This keeps every fetcher busy while never overloading a single host.",
        ],
      },
      {
        heading: "5. robots.txt and DNS",
        bullets: [
          "**robots.txt:** fetch it once per domain, cache it (e.g. 24h), and check every URL against its Disallow rules before fetching. If robots.txt itself times out, back off and don't crawl the domain yet.",
          "**DNS:** resolution can take 10–200ms and public resolvers rate-limit heavy users. Run a local caching resolver and cache records by TTL. At 2,300 fetches/sec, DNS would otherwise become the bottleneck.",
        ],
        callout: {
          kind: "warning",
          text: "Politeness isn't optional in an interview. Crawling without per-domain rate limits looks like a denial-of-service attack, and gets your IP ranges blocked.",
        },
      },
      {
        heading: "6. Deduplication",
        bullets: [
          "**URL dedupe:** normalise first (lowercase the host, remove fragments, sort query parameters, strip tracking parameters), then check a **Bloom filter** of seen URLs. A false positive means we occasionally skip a new URL, which is acceptable. A false negative cannot happen.",
          "**Content dedupe:** many URLs serve identical pages (mirrors, session IDs). Hash the content (e.g. SHA-256) and skip storing it if the hash already exists. For near-duplicates use SimHash, where similar pages have similar fingerprints.",
        ],
      },
      {
        heading: "7. Recrawling and freshness",
        paragraphs: [
          "A **Recrawl Scheduler** reads URL metadata and re-enqueues pages whose `next_crawl` time has arrived. The interval adapts: if a page changed since the last crawl (content hash differs), shorten the interval; if it didn't, lengthen it. News homepages end up crawled hourly, while static docs are crawled monthly. Conditional requests (`If-Modified-Since`, ETag) avoid re-downloading unchanged pages.",
        ],
      },
    ],
    architecture: {
      caption:
        "A loop: the frontier feeds fetchers, fetched pages flow to parsers, and new links pass through the URL filter back into the frontier. Caches for DNS and robots.txt keep fetching fast and polite.",
      nodes: [
        { id: "scheduler", kind: "scheduler", label: "Recrawl Scheduler", x: 0, y: 280 },
        { id: "frontier", kind: "queue", label: "URL Frontier", x: 260, y: 280 },
        { id: "fetcher", kind: "worker", label: "Fetchers (async)", x: 260, y: 0 },
        { id: "dns", kind: "dns", label: "DNS Cache", x: 0, y: 0 },
        { id: "robots", kind: "cache", label: "robots.txt Cache", x: 0, y: -140 },
        { id: "web", kind: "external", label: "Websites", x: 260, y: -140 },
        { id: "fetched", kind: "queue", label: "Fetched Pages", x: 520, y: 0 },
        { id: "rawstore", kind: "storage", label: "Page Store", x: 520, y: -140 },
        { id: "parser", kind: "worker", label: "Parsers", x: 780, y: 0 },
        { id: "contenthash", kind: "cache", label: "Content Hashes", x: 780, y: -140 },
        { id: "filter", kind: "service", label: "URL Filter", x: 780, y: 280 },
        { id: "bloom", kind: "cache", label: "URL Seen (Bloom)", x: 1040, y: 280 },
        { id: "urldb", kind: "sql", label: "URL Metadata DB", x: 520, y: 420 },
      ],
      edges: [
        ["scheduler", "frontier", "seeds + recrawls"],
        ["frontier", "fetcher", "next allowed URL"],
        ["fetcher", "dns", "resolve"],
        ["fetcher", "robots", "allowed?"],
        ["fetcher", "web", "HTTP GET"],
        ["fetcher", "rawstore", "store HTML"],
        ["fetcher", "fetched", "page ref"],
        ["fetched", "parser"],
        ["parser", "contenthash", "dedupe content"],
        ["parser", "filter", "extracted links"],
        ["filter", "bloom", "seen?"],
        ["filter", "frontier", "new URLs"],
        ["filter", "urldb", "record"],
        ["scheduler", "urldb", "due for recrawl"],
      ],
    },
    walkthrough: [
      { title: "Seed the frontier", detail: "The Recrawl Scheduler loads seed URLs (and later, pages due for recrawl) into the URL Frontier, assigning each a priority." },
      { title: "Pick a polite URL", detail: "A fetcher asks the frontier for work. The frontier returns a URL from a domain whose next allowed fetch time has passed, then pushes that domain's next slot into the future." },
      { title: "Check robots and DNS", detail: "The fetcher checks the cached robots.txt rules for the path, and resolves the host via the local DNS cache. Disallowed URLs are dropped." },
      { title: "Fetch and store", detail: "It downloads the page with a timeout and size limit, writes the HTML (compressed) to the Page Store, and enqueues a reference on the Fetched Pages queue." },
      { title: "Parse", detail: "A parser extracts links and text. It hashes the content; if the hash already exists, the page is marked as a duplicate and its links are not followed again." },
      { title: "Filter new links", detail: "The URL Filter normalises each link, applies scope rules (allowed domains, max depth, URL length), and checks the Bloom filter. Unseen URLs are added to the Bloom filter and the frontier." },
      { title: "Schedule recrawls", detail: "Each URL's metadata (last crawl, content hash, change rate) is recorded. The scheduler re-enqueues pages when their adaptive recrawl time arrives." },
    ],
    cases: [
      { scenario: "Spider trap (infinite calendar pages, endless URL parameters)", handling: "Limit crawl depth, URL length and pages per domain; detect repeating path segments; deprioritise domains whose new URLs keep producing duplicate content." },
      { scenario: "A website is slow or returns 5xx errors", handling: "Use timeouts (e.g. 10s), then exponential backoff per domain. After repeated failures, pause the domain and retry hours later." },
      { scenario: "A fetcher machine crashes", handling: "The frontier hands out leases rather than removing URLs. A URL not acknowledged within the lease time goes back into the queue, so nothing is lost." },
      { scenario: "Huge or binary responses", handling: "Check `Content-Type` and `Content-Length` and stop downloading after a cap (e.g. 10 MB). Skip non-HTML content unless it's in scope." },
      { scenario: "Same content at many URLs", handling: "Content hashes (and SimHash for near-duplicates) detect it. Store the page once and link the other URLs to the canonical copy, honouring `rel=canonical`." },
      { scenario: "robots.txt changes to disallow us", handling: "The robots cache expires after 24h, so the new rules take effect within a day. Queued URLs are re-checked at fetch time, not at enqueue time." },
      { scenario: "Redirect chains and loops", handling: "Follow at most 5 redirects, and treat the final URL as the canonical URL in dedupe." },
      { scenario: "Bloom filter false positive", handling: "Roughly 1% of new URLs are wrongly considered seen and skipped. This is acceptable for breadth crawling, and they're often rediscovered through other links." },
    ],
    tradeoffs: [
      { option: "BFS vs priority-based frontier", pros: "BFS is simple and fair", cons: "Priority crawls important pages first, but needs scoring and tuning" },
      { option: "Bloom filter vs exact URL set", pros: "Bloom: ~100× less memory", cons: "Small false-positive rate; can't delete entries" },
      { option: "Fixed vs adaptive recrawl interval", pros: "Fixed is predictable", cons: "Adaptive tracks real change rates and saves bandwidth, but needs per-URL history" },
      { option: "Static HTML vs headless browser rendering", pros: "Static is ~50× cheaper per page", cons: "Misses content rendered by JavaScript" },
    ],
    interviewQuestions: [
      { question: "How do you make the crawler polite?", answer: "Partition the frontier by domain, enforce a minimum delay between requests to the same host (from robots.txt Crawl-delay or a default), obey robots.txt Disallow rules, and identify the bot with a clear User-Agent." },
      { question: "Why use a Bloom filter for seen URLs?", answer: "With billions of URLs, an exact set needs terabytes of memory. A Bloom filter answers \"definitely not seen\" or \"probably seen\" in ~10 bits per URL, and the occasional false positive is acceptable." },
      { question: "How do you distribute the crawl across machines?", answer: "Shard the frontier by hash(domain), so a domain's politeness state lives on exactly one node. Fetchers pull from their shard, which avoids cross-node coordination on rate limits." },
      { question: "How do you recover after a crash?", answer: "The frontier is persisted (Kafka or disk-backed queues), work is leased with timeouts, and URL state lives in the metadata DB. A restarted node resumes from its persisted queue." },
      { question: "How do you decide how often to recrawl a page?", answer: "Track whether the content hash changed at each crawl and adapt the interval: shorten it when the page changes often, lengthen it when it's stable. Weight by page importance." },
    ],
    keyTakeaways: [
      "2,300 pages/sec is I/O-bound: use async fetchers with many connections.",
      "Two-level frontier: priority front queues, per-domain politeness back queues.",
      "Cache DNS and robots.txt; check robots at fetch time.",
      "Normalise URLs, then dedupe with a Bloom filter; dedupe content with hashes.",
      "Lease work so crashes lose nothing, and adapt recrawl intervals to change rates.",
    ],
    challenges: [
      {
        id: "js-rendering",
        title: "JavaScript rendering",
        level: "Intermediate",
        description: "Many modern sites render content in the browser. Add a rendering path without slowing down the cheap static crawl.",
        requirements: [
          "Detect pages that need rendering (little text, heavy scripts)",
          "A separate queue and headless-browser worker pool",
          "Rendered HTML flows back into the normal parser",
        ],
        hints: ["Rendering is ~50× more expensive, so only render pages that need it.", "Block images and fonts in the headless browser to save bandwidth."],
      },
      {
        id: "search-index",
        title: "Build a search index from crawled pages",
        level: "Advanced",
        description: "Turn crawled content into a searchable index with keyword search and simple ranking.",
        requirements: [
          "An indexing pipeline from the Page Store to an inverted index",
          "Link graph extraction for PageRank-style scoring",
          "A Search Service querying the index",
        ],
        hints: ["Store (link_from, link_to) edges while parsing.", "Shard the inverted index by document ID and query all shards in parallel."],
      },
      {
        id: "focused-crawl",
        title: "Focused crawler for one topic",
        level: "Intermediate",
        description: "Crawl only pages about a topic (e.g. job postings), and prioritise links that likely lead to relevant pages.",
        requirements: [
          "A relevance classifier in the parser",
          "Link scores that feed frontier priority",
          "Metrics for harvest rate (relevant pages / pages fetched)",
        ],
        hints: ["Anchor text and the parent page's relevance are strong link signals.", "Keep a small exploration budget for low-scored links."],
      },
      {
        id: "change-alerts",
        title: "Change monitoring alerts",
        level: "Beginner",
        description: "Let users watch specific pages and get notified when the content changes meaningfully.",
        requirements: [
          "A watch list that sets a short recrawl interval for watched URLs",
          "A diff step comparing new and previous content",
          "A notification service for subscribers",
        ],
        hints: ["Ignore changes in timestamps and ads by diffing extracted main text.", "Use SimHash distance as a cheap \"meaningful change\" threshold."],
      },
    ],
  },
];
