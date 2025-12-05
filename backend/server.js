require('dotenv').config({ path: '../.env' });
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Initialize database and table
async function initializeDatabase() {
  let retries = 5;
  while (retries > 0) {
    try {
      const connection = await pool.getConnection();
      await connection.execute(`
        CREATE TABLE IF NOT EXISTS todos (
          id INT AUTO_INCREMENT PRIMARY KEY,
          text VARCHAR(255) NOT NULL,
          completed BOOLEAN DEFAULT FALSE
        )
      `);
      connection.release();
      console.log('Database initialized');
      return;
    } catch (error) {
      console.error(`Error initializing database (retry ${6 - retries}/5):`, error.message);
      retries--;
      if (retries > 0) {
        await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds before retry
      }
    }
  }
  console.error('Failed to initialize database after retries');
}

initializeDatabase();

// GET all todos
app.get('/todos', async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM todos');
    res.json(rows);
  } catch (error) {
    console.error('Error fetching todos:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST new todo
app.post('/todos', async (req, res) => {
  const { text, completed = false } = req.body;
  try {
    const [result] = await pool.execute(
      'INSERT INTO todos (text, completed) VALUES (?, ?)',
      [text, completed]
    );
    const newTodo = { id: result.insertId, text, completed };
    res.status(201).json(newTodo);
  } catch (error) {
    console.error('Error adding todo:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT update todo
app.put('/todos/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  const { text, completed } = req.body;
  try {
    const [result] = await pool.execute(
      'UPDATE todos SET text = ?, completed = ? WHERE id = ?',
      [text, completed, id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Todo not found' });
    }
    const [rows] = await pool.execute('SELECT * FROM todos WHERE id = ?', [id]);
    res.json(rows[0]);
  } catch (error) {
    console.error('Error updating todo:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE todo
app.delete('/todos/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    const [result] = await pool.execute('DELETE FROM todos WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Todo not found' });
    }
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting todo:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
