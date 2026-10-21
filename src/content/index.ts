import { conceptTopics1 } from "./concepts-1";
import { conceptTopics2 } from "./concepts-2";
import { hurryTopics } from "./hurry";
import { patternTopics } from "./patterns";
import { problemTopics1 } from "./problems-1";
import { problemTopics2 } from "./problems-2";
import { technologyTopics } from "./technologies";
import type { Category, CategoryId, Topic } from "./types";

export const CATEGORIES: Category[] = [
  { id: "hurry", title: "Start Here", description: "What the interview really tests, and a framework for the 45 minutes." },
  { id: "concepts", title: "Core Concepts", description: "Scaling, caching, sharding, consistency: the building blocks of every design." },
  { id: "technologies", title: "Key Technologies", description: "Redis, Kafka, Postgres, Elasticsearch, CDNs: when to reach for each, and why." },
  { id: "patterns", title: "Common Patterns", description: "Recurring solutions that show up in almost every real-world problem." },
  { id: "problems", title: "Practice Problems", description: "Full end-to-end designs of real systems, with deep dives and failure cases." },
];

export const TOPICS: Topic[] = [
  ...hurryTopics,
  ...conceptTopics1,
  ...conceptTopics2,
  ...technologyTopics,
  ...patternTopics,
  ...problemTopics1,
  ...problemTopics2,
];

const BY_ID = new Map(TOPICS.map((t) => [t.id, t]));

export function getTopic(id: string | undefined): Topic | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export function topicsIn(category: CategoryId): Topic[] {
  return TOPICS.filter((t) => t.category === category);
}

export function categoryOf(topic: Topic): Category {
  return CATEGORIES.find((c) => c.id === topic.category)!;
}

/** Case- and accent-insensitive search key. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}
