require('dotenv').config({ quiet: true });

const cassandra = require('cassandra-driver');
const cors = require('cors');
const express = require('express');

const app = express();
const port = Number(process.env.PORT || 5000);

const keyspace = process.env.CASSANDRA_KEYSPACE || '23510014';
const tableName = `"${keyspace.replace(/"/g, '""')}".students`;

const client = new cassandra.Client({
  contactPoints: (process.env.CASSANDRA_CONTACT_POINTS || '127.0.0.1')
    .split(',')
    .map((point) => point.trim())
    .filter(Boolean),
  localDataCenter: process.env.CASSANDRA_LOCAL_DATACENTER || 'datacenter1',
  credentials: {
    username: process.env.CASSANDRA_USERNAME || 'cassandra',
    password: process.env.CASSANDRA_PASSWORD || 'password',
  },
});

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:4200,http://127.0.0.1:4200')
  .split(',')
  .map((origin) => origin.trim());

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error('Not allowed by CORS'));
    },
  })
);
app.use(express.json());

function studentFromRow(row) {
  return {
    studentId: row.student_id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    department: row.department,
    semester: row.semester,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function validateStudent(body) {
  const required = ['studentId', 'firstName', 'lastName', 'email', 'department', 'semester'];
  const missing = required.filter((field) => body[field] === undefined || body[field] === '');

  if (missing.length > 0) {
    return `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} required`;
  }

  const semester = Number(body.semester);
  if (!Number.isInteger(semester) || semester < 1) {
    return 'semester must be a positive number';
  }

  return null;
}

async function initDatabase() {
  await client.connect();
  await client.execute(
    `CREATE KEYSPACE IF NOT EXISTS "${keyspace.replace(/"/g, '""')}"
     WITH replication = {'class': 'SimpleStrategy', 'replication_factor': 1}`
  );
  await client.execute(
    `CREATE TABLE IF NOT EXISTS ${tableName} (
      student_id text PRIMARY KEY,
      first_name text,
      last_name text,
      email text,
      phone text,
      department text,
      semester int,
      created_at timestamp,
      updated_at timestamp
    )`
  );
}

app.get('/api/health', async (_req, res) => {
  try {
    await client.execute('SELECT now() FROM system.local');
    res.json({ status: 'ok', keyspace });
  } catch (error) {
    res.status(503).json({ status: 'error', message: error.message });
  }
});

app.get('/api/students', async (_req, res) => {
  try {
    const result = await client.execute(`SELECT * FROM ${tableName}`);
    const students = result.rows
      .map(studentFromRow)
      .sort((a, b) => String(a.studentId).localeCompare(String(b.studentId)));
    res.json(students);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch students', error: error.message });
  }
});

app.get('/api/students/:studentId', async (req, res) => {
  try {
    const result = await client.execute(
      `SELECT * FROM ${tableName} WHERE student_id = ?`,
      [req.params.studentId],
      { prepare: true }
    );

    if (result.rowLength === 0) {
      return res.status(404).json({ message: 'Student not found' });
    }

    return res.json(studentFromRow(result.first()));
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch student', error: error.message });
  }
});

app.post('/api/students', async (req, res) => {
  const errorMessage = validateStudent(req.body);
  if (errorMessage) {
    return res.status(400).json({ message: errorMessage });
  }

  const now = new Date();
  const student = {
    ...req.body,
    semester: Number(req.body.semester),
    phone: req.body.phone || '',
  };

  try {
    await client.execute(
      `INSERT INTO ${tableName}
       (student_id, first_name, last_name, email, phone, department, semester, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        student.studentId,
        student.firstName,
        student.lastName,
        student.email,
        student.phone,
        student.department,
        student.semester,
        now,
        now,
      ],
      { prepare: true }
    );

    return res.status(201).json({ ...student, createdAt: now, updatedAt: now });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to create student', error: error.message });
  }
});

app.put('/api/students/:studentId', async (req, res) => {
  const body = { ...req.body, studentId: req.params.studentId };
  const errorMessage = validateStudent(body);
  if (errorMessage) {
    return res.status(400).json({ message: errorMessage });
  }

  const now = new Date();

  try {
    await client.execute(
      `UPDATE ${tableName}
       SET first_name = ?, last_name = ?, email = ?, phone = ?, department = ?, semester = ?, updated_at = ?
       WHERE student_id = ?`,
      [
        body.firstName,
        body.lastName,
        body.email,
        body.phone || '',
        body.department,
        Number(body.semester),
        now,
        req.params.studentId,
      ],
      { prepare: true }
    );

    return res.json({ ...body, semester: Number(body.semester), updatedAt: now });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update student', error: error.message });
  }
});

app.delete('/api/students/:studentId', async (req, res) => {
  try {
    await client.execute(
      `DELETE FROM ${tableName} WHERE student_id = ?`,
      [req.params.studentId],
      { prepare: true }
    );
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete student', error: error.message });
  }
});

initDatabase()
  .then(() => {
    app.listen(port, () => {
      console.log(`Student API running on http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error('Could not connect to Cassandra:', error.message);
    process.exit(1);
  });

process.on('SIGINT', async () => {
  await client.shutdown();
  process.exit(0);
});
