CREATE KEYSPACE IF NOT EXISTS "23510014"
WITH replication = {'class': 'SimpleStrategy', 'replication_factor': 1};

CREATE TABLE IF NOT EXISTS "23510014".students (
  student_id text PRIMARY KEY,
  first_name text,
  last_name text,
  email text,
  phone text,
  department text,
  semester int,
  created_at timestamp,
  updated_at timestamp
);
