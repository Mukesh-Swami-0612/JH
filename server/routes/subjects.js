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

// Get all subjects
router.get('/', authenticateToken, (req, res) => {
  const db = getDatabase();
  
  db.all(
    `SELECT s.*, d.name as department_name
     FROM subjects s
     LEFT JOIN departments d ON s.department_id = d.id
     ORDER BY s.name`,
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      res.json({ subjects: rows });
    }
  );
});

// Get subject by ID
router.get('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const db = getDatabase();
  
  db.get(
    `SELECT s.*, d.name as department_name
     FROM subjects s
     LEFT JOIN departments d ON s.department_id = d.id
     WHERE s.id = ?`,
    [id],
    (err, row) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      if (!row) {
        return res.status(404).json({ error: 'Subject not found' });
      }

      res.json({ subject: row });
    }
  );
});

// Create new subject
router.post('/', [
  authenticateToken,
  body('name').notEmpty().withMessage('Subject name is required'),
  body('code').notEmpty().withMessage('Subject code is required'),
  body('department_id').isInt().withMessage('Department ID is required'),
  body('credits').isInt({ min: 1, max: 10 }).withMessage('Credits must be between 1 and 10'),
  body('hours_per_week').isInt({ min: 1, max: 20 }).withMessage('Hours per week must be between 1 and 20'),
  body('subject_type').isIn(['theory', 'laboratory', 'project', 'seminar']).withMessage('Invalid subject type')
], (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can create subjects' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, code, department_id, credits, hours_per_week, subject_type } = req.body;
    const db = getDatabase();
    
    // Check if subject code already exists
    db.get(
      'SELECT id FROM subjects WHERE code = ?',
      [code],
      (err, existingSubject) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (existingSubject) {
          return res.status(400).json({ error: 'Subject code already exists' });
        }

        // Insert new subject
        db.run(
          'INSERT INTO subjects (name, code, department_id, credits, hours_per_week, subject_type) VALUES (?, ?, ?, ?, ?, ?)',
          [name, code, department_id, credits, hours_per_week, subject_type],
          function(err) {
            if (err) {
              console.error('Insert error:', err);
              return res.status(500).json({ error: 'Failed to create subject' });
            }

            res.status(201).json({
              message: 'Subject created successfully',
              subject: {
                id: this.lastID,
                name,
                code,
                department_id,
                credits,
                hours_per_week,
                subject_type
              }
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('Create subject error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update subject
router.put('/:id', [
  authenticateToken,
  body('name').optional().notEmpty().withMessage('Name cannot be empty'),
  body('code').optional().notEmpty().withMessage('Code cannot be empty'),
  body('department_id').optional().isInt().withMessage('Department ID must be an integer'),
  body('credits').optional().isInt({ min: 1, max: 10 }).withMessage('Credits must be between 1 and 10'),
  body('hours_per_week').optional().isInt({ min: 1, max: 20 }).withMessage('Hours per week must be between 1 and 20'),
  body('subject_type').optional().isIn(['theory', 'laboratory', 'project', 'seminar']).withMessage('Invalid subject type')
], (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can update subjects' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { name, code, department_id, credits, hours_per_week, subject_type } = req.body;
    const db = getDatabase();
    
    // Check if subject exists
    db.get(
      'SELECT * FROM subjects WHERE id = ?',
      [id],
      (err, existingSubject) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (!existingSubject) {
          return res.status(404).json({ error: 'Subject not found' });
        }

        // Check if new code conflicts with existing subjects
        if (code && code !== existingSubject.code) {
          db.get(
            'SELECT id FROM subjects WHERE code = ? AND id != ?',
            [code, id],
            (err, conflictSubject) => {
              if (err) {
                console.error('Database error:', err);
                return res.status(500).json({ error: 'Database error occurred' });
              }

              if (conflictSubject) {
                return res.status(400).json({ error: 'Subject code already exists' });
              }

              // Update subject
              updateSubject();
            }
          );
        } else {
          updateSubject();
        }

        function updateSubject() {
          const updateFields = [];
          const updateValues = [];
          
          if (name) {
            updateFields.push('name = ?');
            updateValues.push(name);
          }
          if (code) {
            updateFields.push('code = ?');
            updateValues.push(code);
          }
          if (department_id) {
            updateFields.push('department_id = ?');
            updateValues.push(department_id);
          }
          if (credits !== undefined) {
            updateFields.push('credits = ?');
            updateValues.push(credits);
          }
          if (hours_per_week !== undefined) {
            updateFields.push('hours_per_week = ?');
            updateValues.push(hours_per_week);
          }
          if (subject_type) {
            updateFields.push('subject_type = ?');
            updateValues.push(subject_type);
          }
          
          if (updateFields.length === 0) {
            return res.status(400).json({ error: 'No fields to update' });
          }
          
          updateValues.push(id);
          
          db.run(
            `UPDATE subjects SET ${updateFields.join(', ')} WHERE id = ?`,
            updateValues,
            function(err) {
              if (err) {
                console.error('Update error:', err);
                return res.status(500).json({ error: 'Failed to update subject' });
              }

              res.json({
                message: 'Subject updated successfully',
                subject_id: id
              });
            }
          );
        }
      }
    );
  } catch (error) {
    console.error('Update subject error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete subject
router.delete('/:id', authenticateToken, (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can delete subjects' });
    }

    const { id } = req.params;
    const db = getDatabase();
    
    // Check if subject has associated schedules
    db.get(
      'SELECT COUNT(*) as count FROM schedules WHERE subject_id = ?',
      [id],
      (err, scheduleCount) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (scheduleCount.count > 0) {
          return res.status(400).json({ 
            error: 'Cannot delete subject with associated schedules' 
          });
        }

        // Delete subject
        db.run(
          'DELETE FROM subjects WHERE id = ?',
          [id],
          function(err) {
            if (err) {
              console.error('Delete error:', err);
              return res.status(500).json({ error: 'Failed to delete subject' });
            }

            if (this.changes === 0) {
              return res.status(404).json({ error: 'Subject not found' });
            }

            res.json({
              message: 'Subject deleted successfully',
              subject_id: id
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('Delete subject error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
