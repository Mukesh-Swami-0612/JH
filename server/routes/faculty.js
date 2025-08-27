const express = require('express');
const { body, validationResult } = require('express-validator');
const { getDatabase } = require('../database/init');

const router = express.Router();

// Middleware to verify JWT token
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  const jwt = require('jsonwebtoken');
  const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-here';
  
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

// Get all faculty
router.get('/', authenticateToken, (req, res) => {
  const db = getDatabase();
  
  db.all(
    `SELECT f.*, d.name as department_name, 
            GROUP_CONCAT(s.name) as subject_names
     FROM faculty f
     LEFT JOIN departments d ON f.department_id = d.id
     LEFT JOIN faculty_subjects fs ON f.id = fs.faculty_id
     LEFT JOIN subjects s ON fs.subject_id = s.id
     GROUP BY f.id
     ORDER BY f.name`,
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      res.json({ faculty: rows });
    }
  );
});

// Get faculty by ID
router.get('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const db = getDatabase();
  
  db.get(
    `SELECT f.*, d.name as department_name
     FROM faculty f
     LEFT JOIN departments d ON f.department_id = d.id
     WHERE f.id = ?`,
    [id],
    (err, row) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      if (!row) {
        return res.status(404).json({ error: 'Faculty not found' });
      }

      res.json({ faculty: row });
    }
  );
});

// Create new faculty
router.post('/', [
  authenticateToken,
  body('name').notEmpty().withMessage('Faculty name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('department_id').isInt().withMessage('Department ID is required'),
  body('designation').optional().isString().withMessage('Designation must be a string'),
  body('max_hours_per_week').optional().isInt({ min: 1, max: 60 }).withMessage('Max hours must be between 1 and 60'),
  body('leaves_per_month').optional().isInt({ min: 0, max: 10 }).withMessage('Leaves per month must be between 0 and 10')
], (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can create faculty' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, email, department_id, designation, max_hours_per_week, leaves_per_month } = req.body;
    const db = getDatabase();
    
    // Check if email already exists
    db.get(
      'SELECT id FROM faculty WHERE email = ?',
      [email],
      (err, existingFaculty) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (existingFaculty) {
          return res.status(400).json({ error: 'Email already exists' });
        }

        // Insert new faculty
        db.run(
          'INSERT INTO faculty (name, email, department_id, designation, max_hours_per_week, leaves_per_month) VALUES (?, ?, ?, ?, ?, ?)',
          [name, email, department_id, designation, max_hours_per_week || 40, leaves_per_month || 2],
          function(err) {
            if (err) {
              console.error('Insert error:', err);
              return res.status(500).json({ error: 'Failed to create faculty' });
            }

            res.status(201).json({
              message: 'Faculty created successfully',
              faculty: {
                id: this.lastID,
                name,
                email,
                department_id,
                designation,
                max_hours_per_week: max_hours_per_week || 40,
                leaves_per_month: leaves_per_month || 2
              }
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('Create faculty error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update faculty
router.put('/:id', [
  authenticateToken,
  body('name').optional().notEmpty().withMessage('Name cannot be empty'),
  body('email').optional().isEmail().withMessage('Valid email is required'),
  body('department_id').optional().isInt().withMessage('Department ID must be an integer'),
  body('designation').optional().isString().withMessage('Designation must be a string'),
  body('max_hours_per_week').optional().isInt({ min: 1, max: 60 }).withMessage('Max hours must be between 1 and 60'),
  body('leaves_per_month').optional().isInt({ min: 0, max: 10 }).withMessage('Leaves per month must be between 0 and 10')
], (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can update faculty' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { name, email, department_id, designation, max_hours_per_week, leaves_per_month } = req.body;
    const db = getDatabase();
    
    // Check if faculty exists
    db.get(
      'SELECT * FROM faculty WHERE id = ?',
      [id],
      (err, existingFaculty) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (!existingFaculty) {
          return res.status(404).json({ error: 'Faculty not found' });
        }

        // Check if new email conflicts with existing faculty
        if (email && email !== existingFaculty.email) {
          db.get(
            'SELECT id FROM faculty WHERE email = ? AND id != ?',
            [email, id],
            (err, conflictFaculty) => {
              if (err) {
                console.error('Database error:', err);
                return res.status(500).json({ error: 'Database error occurred' });
              }

              if (conflictFaculty) {
                return res.status(400).json({ error: 'Email already exists' });
              }

              // Update faculty
              updateFaculty();
            }
          );
        } else {
          updateFaculty();
        }

        function updateFaculty() {
          const updateFields = [];
          const updateValues = [];
          
          if (name) {
            updateFields.push('name = ?');
            updateValues.push(name);
          }
          if (email) {
            updateFields.push('email = ?');
            updateValues.push(email);
          }
          if (department_id) {
            updateFields.push('department_id = ?');
            updateValues.push(department_id);
          }
          if (designation !== undefined) {
            updateFields.push('designation = ?');
            updateValues.push(designation);
          }
          if (max_hours_per_week !== undefined) {
            updateFields.push('max_hours_per_week = ?');
            updateValues.push(max_hours_per_week);
          }
          if (leaves_per_month !== undefined) {
            updateFields.push('leaves_per_month = ?');
            updateValues.push(leaves_per_month);
          }
          
          if (updateFields.length === 0) {
            return res.status(400).json({ error: 'No fields to update' });
          }
          
          updateValues.push(id);
          
          db.run(
            `UPDATE faculty SET ${updateFields.join(', ')} WHERE id = ?`,
            updateValues,
            function(err) {
              if (err) {
                console.error('Update error:', err);
                return res.status(500).json({ error: 'Failed to update faculty' });
              }

              res.json({
                message: 'Faculty updated successfully',
                faculty_id: id
              });
            }
          );
        }
      }
    );
  } catch (error) {
    console.error('Update faculty error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete faculty
router.delete('/:id', authenticateToken, (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can delete faculty' });
    }

    const { id } = req.params;
    const db = getDatabase();
    
    // Check if faculty has associated schedules
    db.get(
      'SELECT COUNT(*) as count FROM schedules WHERE faculty_id = ?',
      [id],
      (err, scheduleCount) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (scheduleCount.count > 0) {
          return res.status(400).json({ 
            error: 'Cannot delete faculty with associated schedules' 
          });
        }

        // Delete faculty
        db.run(
          'DELETE FROM faculty WHERE id = ?',
          [id],
          function(err) {
            if (err) {
              console.error('Delete error:', err);
              return res.status(500).json({ error: 'Failed to delete faculty' });
            }

            if (this.changes === 0) {
              return res.status(404).json({ error: 'Faculty not found' });
            }

            res.json({
              message: 'Faculty deleted successfully',
              faculty_id: id
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('Delete faculty error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
