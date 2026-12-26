-- v1. Stable relational keys and indexed joins. The payload retains a lossless
-- interchange record, including optional source locator fields from newer tools.
CREATE TABLE version (singleton INTEGER PRIMARY KEY CHECK(singleton=1), revision INTEGER NOT NULL) STRICT;
INSERT INTO version VALUES(1,0);

CREATE TABLE courses(id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data) AND id=json_extract(data,'$.id'))) STRICT;
CREATE TABLE concepts(id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data) AND id=json_extract(data,'$.id')),
 name TEXT AS (json_extract(data,'$.name')) STORED NOT NULL) STRICT;
CREATE TABLE aliases(concept_id TEXT REFERENCES concepts(id), label TEXT COLLATE NOCASE, PRIMARY KEY(concept_id,label)) STRICT;
CREATE INDEX alias_lookup ON aliases(label);
CREATE TABLE goals(id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data) AND id=json_extract(data,'$.id')),
 concept_id TEXT AS (json_extract(data,'$.conceptId')) STORED NOT NULL REFERENCES concepts(id)) STRICT;
CREATE INDEX objectives ON goals(concept_id);
CREATE TABLE cards(id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data) AND id=json_extract(data,'$.id')),
 course_id TEXT AS (json_extract(data,'$.courseId')) STORED NOT NULL REFERENCES courses(id),
 goal_id TEXT AS (json_extract(data,'$.goalId')) STORED NOT NULL REFERENCES goals(id),
 slide INTEGER AS (json_extract(data,'$.slide')) STORED NOT NULL,
 cue INTEGER AS (json_extract(data,'$.cue')) STORED NOT NULL) STRICT;
CREATE INDEX course_cards ON cards(course_id,slide);
CREATE INDEX goal_cards ON cards(goal_id);
CREATE TABLE edges(id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data) AND id=json_extract(data,'$.id')),
 src TEXT AS (json_extract(data,'$.from')) STORED NOT NULL REFERENCES goals(id),
 dst TEXT AS (json_extract(data,'$.to')) STORED NOT NULL REFERENCES goals(id),
 kind TEXT AS (json_extract(data,'$.kind')) STORED NOT NULL CHECK(kind IN ('requires','helpful','related')),
 route TEXT AS (json_extract(data,'$.route')) STORED NOT NULL,
 CHECK(src<>dst), UNIQUE(src,dst,kind,route)) STRICT;
CREATE INDEX incoming ON edges(dst,kind,route);
CREATE TABLE decisions(id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data) AND id=json_extract(data,'$.id')),
 a TEXT AS (json_extract(data,'$.a')) STORED NOT NULL REFERENCES concepts(id),
 b TEXT AS (json_extract(data,'$.b')) STORED NOT NULL REFERENCES concepts(id),
 relation TEXT AS (json_extract(data,'$.relation')) STORED NOT NULL, CHECK(a<b)) STRICT;
CREATE INDEX mapping ON decisions(a,b);
CREATE TABLE events(id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data) AND id=json_extract(data,'$.id')),
 learner TEXT AS (json_extract(data,'$.learner')) STORED NOT NULL,
 card_id TEXT AS (json_extract(data,'$.cardId')) STORED NOT NULL REFERENCES cards(id),
 at_ms INTEGER AS (json_extract(data,'$.at')) STORED NOT NULL,
 rating TEXT AS (json_extract(data,'$.rating')) STORED NOT NULL,
 assisted INTEGER AS (json_extract(data,'$.assisted')) STORED NOT NULL) STRICT;
CREATE INDEX by_learner ON events(learner,card_id,at_ms);
CREATE TABLE edgeLog(id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data) AND id=json_extract(data,'$.id'))) STRICT;
CREATE VIEW upstream AS WITH RECURSIVE reach(foundation,target) AS (
 SELECT src,dst FROM edges WHERE kind='requires'
 UNION
 SELECT r.foundation,e.dst FROM reach r JOIN edges e ON r.target=e.src WHERE e.kind='requires'
) SELECT * FROM reach WHERE foundation <> target;
PRAGMA user_version=1;
