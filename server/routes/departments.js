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

// Get all departments
router.get('/', authenticateToken, (req, res) => {
  const db = getDatabase();
  
  db.all(
    'SELECT * FROM departments ORDER BY name',
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      res.json({ departments: rows });
    }
  );
});

// Get department by ID
router.get('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const db = getDatabase();
  
  db.get(
    'SELECT * FROM departments WHERE id = ?',
    [id],
    (err, row) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      if (!row) {
        return res.status(404).json({ error: 'Department not found' });
      }

      res.json({ department: row });
    }
  );
});

// Create new department
router.post('/', [
  authenticateToken,
  body('name').notEmpty().withMessage('Department name is required'),
  body('code').notEmpty().withMessage('Department code is required'),
  body('description').optional().isString().withMessage('Description must be a string')
], (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can create departments' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, code, description } = req.body;
    const db = getDatabase();
    
    // Check if department code already exists
    db.get(
      'SELECT id FROM departments WHERE code = ?',
      [code],
      (err, existingDept) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (existingDept) {
          return res.status(400).json({ error: 'Department code already exists' });
        }

        // Insert new department
        db.run(
          'INSERT INTO departments (name, code, description) VALUES (?, ?, ?)',
          [name, code, description],
          function(err) {
            if (err) {
              console.error('Insert error:', err);
              return res.status(500).json({ error: 'Failed to create department' });
            }

            res.status(201).json({
              message: 'Department created successfully',
              department: {
                id: this.lastID,
                name,
                code,
                description
              }
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('Create department error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update department
router.put('/:id', [
  authenticateToken,
  body('name').optional().notEmpty().withMessage('Department name cannot be empty'),
  body('code').optional().notEmpty().withMessage('Department code cannot be empty'),
  body('description').optional().isString().withMessage('Description must be a string')
], (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can update departments' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { name, code, description } = req.body;
    const db = getDatabase();
    
    // Check if department exists
    db.get(
      'SELECT * FROM departments WHERE id = ?',
      [id],
      (err, existingDept) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (!existingDept) {
          return res.status(404).json({ error: 'Department not found' });
        }

        // Check if new code conflicts with existing departments
        if (code && code !== existingDept.code) {
          db.get(
            'SELECT id FROM departments WHERE code = ? AND id != ?',
            [code, id],
            (err, conflictDept) => {
              if (err) {
                console.error('Database error:', err);
                return res.status(500).json({ error: 'Database error occurred' });
              }

              if (conflictDept) {
                return res.status(400).json({ error: 'Department code already exists' });
              }

              // Update department
              updateDepartment();
            }
          );
        } else {
          updateDepartment();
        }

        function updateDepartment() {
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
          if (description !== undefined) {
            updateFields.push('description = ?');
            updateValues.push(description);
          }
          
          if (updateFields.length === 0) {
            return res.status(400).json({ error: 'No fields to update' });
          }
          
          updateValues.push(id);
          
          db.run(
            `UPDATE departments SET ${updateFields.join(', ')} WHERE id = ?`,
            updateValues,
            function(err) {
              if (err) {
                console.error('Update error:', err);
                return res.status(500).json({ error: 'Failed to update department' });
              }

              res.json({
                message: 'Department updated successfully',
                department_id: id
              });
            }
          );
        }
      }
    );
  } catch (error) {
    console.error('Update department error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete department
router.delete('/:id', authenticateToken, (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can delete departments' });
    }

    const { id } = req.params;
    const db = getDatabase();
    
    // Check if department has associated records
    db.get(
      'SELECT COUNT(*) as count FROM faculty WHERE department_id = ?',
      [id],
      (err, facultyCount) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (facultyCount.count > 0) {
          return res.status(400).json({ 
            error: 'Cannot delete department with associated faculty members' 
          });
        }

        db.get(
          'SELECT COUNT(*) as count FROM subjects WHERE department_id = ?',
          [id],
          (err, subjectCount) => {
            if (err) {
              console.error('Database error:', err);
              return res.status(500).json({ error: 'Database error occurred' });
            }

            if (subjectCount.count > 0) {
              return res.status(400).json({ 
                error: 'Cannot delete department with associated subjects' 
              });
            }

            db.get(
              'SELECT COUNT(*) as count FROM batches WHERE department_id = ?',
              [id],
              (err, batchCount) => {
                if (err) {
                  console.error('Database error:', err);
                  return res.status(500).json({ error: 'Database error occurred' });
                }

                if (batchCount.count > 0) {
                  return res.status(400).json({ 
                    error: 'Cannot delete department with associated batches' 
                  });
                }

                // Delete department
                db.run(
                  'DELETE FROM departments WHERE id = ?',
                  [id],
                  function(err) {
                    if (err) {
                      console.error('Delete error:', err);
                      return res.status(500).json({ error: 'Failed to delete department' });
                    }

                    if (this.changes === 0) {
                      return res.status(404).json({ error: 'Department not found' });
                    }

                    res.json({
                      message: 'Department deleted successfully',
                      department_id: id
                    });
                  }
                );
              }
            );
          }
        );
      }
    );
  } catch (error) {
    console.error('Delete department error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get department statistics
router.get('/:id/stats', authenticateToken, (req, res) => {
  const { id } = req.params;
  const db = getDatabase();
  
  db.get(
    `SELECT 
       d.name as department_name,
       d.code as department_code,
       COUNT(DISTINCT f.id) as faculty_count,
       COUNT(DISTINCT s.id) as subject_count,
       COUNT(DISTINCT b.id) as batch_count,
       COUNT(DISTINCT c.id) as classroom_count
     FROM departments d
     LEFT JOIN faculty f ON d.id = f.department_id
     LEFT JOIN subjects s ON d.id = s.department_id
     LEFT JOIN batches b ON d.id = b.department_id
     LEFT JOIN classrooms c ON d.id = c.department_id
     WHERE d.id = ?
     GROUP BY d.id`,
    [id],
    (err, stats) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      if (!stats) {
        return res.status(404).json({ error: 'Department not found' });
      }

      res.json({ statistics: stats });
    }
  );
});

module.exports = router;
