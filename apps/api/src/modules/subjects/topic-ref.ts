import type { TopicRef } from "@budlearn/contracts";

/** From a query that joins a topic and its subject, either of which may be missing. */
export const toTopicRef = (row: {
  topicId: string | null;
  topicName: string | null;
  subjectName: string | null;
}): TopicRef | null =>
  row.topicId && row.topicName && row.subjectName
    ? { id: row.topicId, name: row.topicName, subjectName: row.subjectName }
    : null;
