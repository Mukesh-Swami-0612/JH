const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, 'scheduler.db');
const db = new sqlite3.Database(dbPath);

// Enable foreign keys
db.run('PRAGMA foreign_keys = ON');

const initializeDatabase = async () => {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // Create users table
      db.run(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE NOT NULL,
          email TEXT UNIQUE NOT NULL,
          password TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'user',
          department_id INTEGER,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (department_id) REFERENCES departments (id)
        )
      `);

      // Create departments table
      db.run(`
        CREATE TABLE IF NOT EXISTS departments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          code TEXT UNIQUE NOT NULL,
          description TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create faculty table
      db.run(`
        CREATE TABLE IF NOT EXISTS faculty (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT UNIQUE NOT NULL,
          department_id INTEGER NOT NULL,
          designation TEXT,
          max_hours_per_week INTEGER DEFAULT 40,
          leaves_per_month INTEGER DEFAULT 2,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (department_id) REFERENCES departments (id)
        )
      `);

      // Create classrooms table
      db.run(`
        CREATE TABLE IF NOT EXISTS classrooms (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          capacity INTEGER NOT NULL,
          room_type TEXT NOT NULL DEFAULT 'classroom',
          building TEXT,
          floor INTEGER,
          equipment TEXT,
          is_available BOOLEAN DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create subjects table
      db.run(`
        CREATE TABLE IF NOT EXISTS subjects (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          code TEXT UNIQUE NOT NULL,
          department_id INTEGER NOT NULL,
          credits INTEGER NOT NULL,
          hours_per_week INTEGER NOT NULL,
          subject_type TEXT DEFAULT 'theory',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (department_id) REFERENCES departments (id)
        )
      `);

      // Create batches table
      db.run(`
        CREATE TABLE IF NOT EXISTS batches (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          department_id INTEGER NOT NULL,
          semester INTEGER NOT NULL,
          academic_year TEXT NOT NULL,
          student_count INTEGER NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (department_id) REFERENCES departments (id)
        )
      `);

      // Create faculty_subjects table (many-to-many relationship)
      db.run(`
        CREATE TABLE IF NOT EXISTS faculty_subjects (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          faculty_id INTEGER NOT NULL,
          subject_id INTEGER NOT NULL,
          proficiency_level TEXT DEFAULT 'expert',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (faculty_id) REFERENCES faculty (id),
          FOREIGN KEY (subject_id) REFERENCES subjects (id),
          UNIQUE(faculty_id, subject_id)
        )
      `);

      // Create schedules table
      db.run(`
        CREATE TABLE IF NOT EXISTS schedules (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          batch_id INTEGER NOT NULL,
          subject_id INTEGER NOT NULL,
          faculty_id INTEGER NOT NULL,
          classroom_id INTEGER NOT NULL,
          day_of_week INTEGER NOT NULL,
          start_time TEXT NOT NULL,
          end_time TEXT NOT NULL,
          schedule_type TEXT DEFAULT 'regular',
          status TEXT DEFAULT 'pending',
          created_by INTEGER NOT NULL,
          approved_by INTEGER,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (batch_id) REFERENCES batches (id),
          FOREIGN KEY (subject_id) REFERENCES subjects (id),
          FOREIGN KEY (faculty_id) REFERENCES faculty (id),
          FOREIGN KEY (classroom_id) REFERENCES classrooms (id),
          FOREIGN KEY (created_by) REFERENCES users (id),
          FOREIGN KEY (approved_by) REFERENCES users (id)
        )
      `);

      // Create schedule_constraints table
      db.run(`
        CREATE TABLE IF NOT EXISTS schedule_constraints (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          constraint_type TEXT NOT NULL,
          constraint_value TEXT NOT NULL,
          priority INTEGER DEFAULT 1,
          is_active BOOLEAN DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Insert default admin user
      db.get("SELECT id FROM users WHERE username = 'admin'", (err, row) => {
        if (!row) {
          const hashedPassword = bcrypt.hashSync('admin123', 10);
          db.run(`
            INSERT INTO users (username, email, password, role) 
            VALUES (?, ?, ?, ?)
          `, ['admin', 'admin@scheduler.com', hashedPassword, 'admin']);
        }
      });

      // Insert sample departments
      db.get("SELECT id FROM departments WHERE code = 'CSE'", (err, row) => {
        if (!row) {
          db.run(`
            INSERT INTO departments (name, code, description) 
            VALUES 
            ('Computer Science Engineering', 'CSE', 'Computer Science and Engineering Department'),
            ('Electrical Engineering', 'EEE', 'Electrical and Electronics Engineering Department'),
            ('Mechanical Engineering', 'MECH', 'Mechanical Engineering Department'),
            ('Civil Engineering', 'CIVIL', 'Civil Engineering Department')
          `);
        }
      });

      // Insert sample classrooms
      db.get("SELECT id FROM classrooms WHERE name = 'CSE-101'", (err, row) => {
        if (!row) {
          db.run(`
            INSERT INTO classrooms (name, capacity, room_type, building, floor) 
            VALUES 
            ('CSE-101', 60, 'classroom', 'Main Block', 1),
            ('CSE-102', 60, 'classroom', 'Main Block', 1),
            ('CSE-Lab1', 30, 'laboratory', 'Main Block', 1),
            ('CSE-Lab2', 30, 'laboratory', 'Main Block', 1),
            ('Auditorium-1', 200, 'auditorium', 'Main Block', 1)
          `);
        }
      });

      // Insert sample subjects
      db.get("SELECT id FROM subjects WHERE code = 'CS101'", (err, row) => {
        if (!row) {
          db.run(`
            INSERT INTO subjects (name, code, department_id, credits, hours_per_week, subject_type) 
            VALUES 
            ('Programming Fundamentals', 'CS101', 1, 4, 6, 'theory'),
            ('Data Structures', 'CS201', 1, 4, 6, 'theory'),
            ('Database Systems', 'CS301', 1, 4, 6, 'theory'),
            ('Computer Networks', 'CS401', 1, 4, 6, 'theory'),
            ('Software Engineering', 'CS501', 1, 4, 6, 'theory')
          `);
        }
      });

      // Insert sample faculty
      db.get("SELECT id FROM faculty WHERE email = 'faculty1@college.com'", (err, row) => {
        if (!row) {
          db.run(`
            INSERT INTO faculty (name, email, department_id, designation) 
            VALUES 
            ('Dr. John Smith', 'faculty1@college.com', 1, 'Professor'),
            ('Dr. Sarah Johnson', 'faculty2@college.com', 1, 'Associate Professor'),
            ('Dr. Michael Brown', 'faculty3@college.com', 1, 'Assistant Professor'),
            ('Dr. Emily Davis', 'faculty4@college.com', 1, 'Professor')
          `);
        }
      });

      // Insert sample batches
      db.get("SELECT id FROM batches WHERE name = 'CSE-2023'", (err, row) => {
        if (!row) {
          db.run(`
            INSERT INTO batches (name, department_id, semester, academic_year, student_count) 
            VALUES 
            ('CSE-2023', 1, 1, '2023-24', 60),
            ('CSE-2022', 1, 3, '2023-24', 58),
            ('CSE-2021', 1, 5, '2023-24', 55)
          `);
        }
      });

      // Insert faculty-subject relationships
      db.get("SELECT id FROM faculty_subjects WHERE faculty_id = 1 AND subject_id = 1", (err, row) => {
        if (!row) {
          db.run(`
            INSERT INTO faculty_subjects (faculty_id, subject_id, proficiency_level) 
            VALUES 
            (1, 1, 'expert'),
            (1, 2, 'expert'),
            (2, 3, 'expert'),
            (2, 4, 'expert'),
            (3, 5, 'expert')
          `);
        }
      });

      // Insert default constraints
      db.get("SELECT id FROM schedule_constraints WHERE constraint_type = 'max_classes_per_day'", (err, row) => {
        if (!row) {
          db.run(`
            INSERT INTO schedule_constraints (constraint_type, constraint_value, priority) 
            VALUES 
            ('max_classes_per_day', '8', 1),
            ('max_hours_per_day', '8', 1),
            ('lunch_break_start', '12:00', 2),
            ('lunch_break_end', '13:00', 2),
            ('working_hours_start', '08:00', 1),
            ('working_hours_end', '17:00', 1)
          `);
        }
      });

      db.run('COMMIT');
      resolve();
    });
  });
};

const getDatabase = () => db;

module.exports = {
  initializeDatabase,
  getDatabase
};
