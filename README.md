# Student CRUD Web Application

Simple student information CRUD app built with Angular, Node.js, Express, and Cassandra.

## Cassandra

The backend creates the keyspace and table automatically on startup.

- Keyspace: `"23510014"`
- Username: `cassandra`
- Password: `password`
- Default contact point: `127.0.0.1`
- Default local datacenter: `datacenter1`

You can also run `backend/schema.cql` manually in `cqlsh`.

## Run

Install and start the backend:

```bash
cd backend
npm install
npm start
```

Start the Angular frontend in another terminal:

```bash
cd frontend
npm install
npm start
```

Open `http://localhost:4200`.
