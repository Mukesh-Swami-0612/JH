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

// Get all batches
router.get('/', authenticateToken, (req, res) => {
  const db = getDatabase();
  
  db.all(
    `SELECT b.*, d.name as department_name
     FROM batches b
     LEFT JOIN departments d ON b.department_id = d.id
     ORDER BY b.academic_year DESC, b.semester`,
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      res.json({ batches: rows });
    }
  );
});

// Get batch by ID
router.get('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const db = getDatabase();
  
  db.get(
    `SELECT b.*, d.name as department_name
     FROM batches b
     LEFT JOIN departments d ON b.department_id = d.id
     WHERE b.id = ?`,
    [id],
    (err, row) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      if (!row) {
        return res.status(404).json({ error: 'Batch not found' });
      }

      res.json({ batch: row });
    }
  );
});

// Create new batch
router.post('/', [
  authenticateToken,
  body('name').notEmpty().withMessage('Batch name is required'),
  body('department_id').isInt().withMessage('Department ID is required'),
  body('semester').isInt({ min: 1, max: 8 }).withMessage('Semester must be between 1 and 8'),
  body('academic_year').notEmpty().withMessage('Academic year is required'),
  body('student_count').isInt({ min: 1, max: 200 }).withMessage('Student count must be between 1 and 200')
], (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can create batches' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, department_id, semester, academic_year, student_count } = req.body;
    const db = getDatabase();
    
    // Check if batch name already exists
    db.get(
      'SELECT id FROM batches WHERE name = ?',
      [name],
      (err, existingBatch) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (existingBatch) {
          return res.status(400).json({ error: 'Batch name already exists' });
        }

        // Insert new batch
        db.run(
          'INSERT INTO batches (name, department_id, semester, academic_year, student_count) VALUES (?, ?, ?, ?, ?)',
          [name, department_id, semester, academic_year, student_count],
          function(err) {
            if (err) {
              console.error('Insert error:', err);
              return res.status(500).json({ error: 'Failed to create batch' });
            }

            res.status(201).json({
              message: 'Batch created successfully',
              batch: {
                id: this.lastID,
                name,
                department_id,
                semester,
                academic_year,
                student_count
              }
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('Create batch error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update batch
router.put('/:id', [
  authenticateToken,
  body('name').optional().notEmpty().withMessage('Name cannot be empty'),
  body('department_id').optional().isInt().withMessage('Department ID must be an integer'),
  body('semester').optional().isInt({ min: 1, max: 8 }).withMessage('Semester must be between 1 and 8'),
  body('academic_year').optional().notEmpty().withMessage('Academic year cannot be empty'),
  body('student_count').optional().isInt({ min: 1, max: 200 }).withMessage('Student count must be between 1 and 200')
], (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can update batches' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { name, department_id, semester, academic_year, student_count } = req.body;
    const db = getDatabase();
    
    // Check if batch exists
    db.get(
      'SELECT * FROM batches WHERE id = ?',
      [id],
      (err, existingBatch) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (!existingBatch) {
          return res.status(404).json({ error: 'Batch not found' });
        }

        // Check if new name conflicts with existing batches
        if (name && name !== existingBatch.name) {
          db.get(
            'SELECT id FROM batches WHERE name = ? AND id != ?',
            [name, id],
            (err, conflictBatch) => {
              if (err) {
                console.error('Database error:', err);
                return res.status(500).json({ error: 'Database error occurred' });
              }

              if (conflictBatch) {
                return res.status(400).json({ error: 'Batch name already exists' });
              }

              // Update batch
              updateBatch();
            }
          );
        } else {
          updateBatch();
        }

        function updateBatch() {
          const updateFields = [];
          const updateValues = [];
          
          if (name) {
            updateFields.push('name = ?');
            updateValues.push(name);
          }
          if (department_id) {
            updateFields.push('department_id = ?');
            updateValues.push(department_id);
          }
          if (semester !== undefined) {
            updateFields.push('semester = ?');
            updateValues.push(semester);
          }
          if (academic_year) {
            updateFields.push('academic_year = ?');
            updateValues.push(academic_year);
          }
          if (student_count !== undefined) {
            updateFields.push('student_count = ?');
            updateValues.push(student_count);
          }
          
          if (updateFields.length === 0) {
            return res.status(400).json({ error: 'No fields to update' });
          }
          
          updateValues.push(id);
          
          db.run(
            `UPDATE batches SET ${updateFields.join(', ')} WHERE id = ?`,
            updateValues,
            function(err) {
              if (err) {
                console.error('Update error:', err);
                return res.status(500).json({ error: 'Failed to update batch' });
              }

              res.json({
                message: 'Batch updated successfully',
                batch_id: id
              });
            }
          );
        }
      }
    );
  } catch (error) {
    console.error('Update batch error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete batch
router.delete('/:id', authenticateToken, (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can delete batches' });
    }

    const { id } = req.params;
    const db = getDatabase();
    
    // Check if batch has associated schedules
    db.get(
      'SELECT COUNT(*) as count FROM schedules WHERE batch_id = ?',
      [id],
      (err, scheduleCount) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (scheduleCount.count > 0) {
          return res.status(400).json({ 
            error: 'Cannot delete batch with associated schedules' 
          });
        }

        // Delete batch
        db.run(
          'DELETE FROM batches WHERE id = ?',
          [id],
          function(err) {
            if (err) {
              console.error('Delete error:', err);
              return res.status(500).json({ error: 'Failed to delete batch' });
            }

            if (this.changes === 0) {
              return res.status(404).json({ error: 'Batch not found' });
            }

            res.json({
              message: 'Batch deleted successfully',
              batch_id: id
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('Delete batch error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
