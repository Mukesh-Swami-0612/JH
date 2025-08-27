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

// Get all classrooms
router.get('/', authenticateToken, (req, res) => {
  const db = getDatabase();
  
  db.all(
    'SELECT * FROM classrooms ORDER BY name',
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      res.json({ classrooms: rows });
    }
  );
});

// Get classroom by ID
router.get('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const db = getDatabase();
  
  db.get(
    'SELECT * FROM classrooms WHERE id = ?',
    [id],
    (err, row) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      if (!row) {
        return res.status(404).json({ error: 'Classroom not found' });
      }

      res.json({ classroom: row });
    }
  );
});

// Create new classroom
router.post('/', [
  authenticateToken,
  body('name').notEmpty().withMessage('Classroom name is required'),
  body('capacity').isInt({ min: 1 }).withMessage('Capacity must be a positive integer'),
  body('room_type').isIn(['classroom', 'laboratory', 'auditorium', 'seminar']).withMessage('Invalid room type'),
  body('building').optional().isString().withMessage('Building must be a string'),
  body('floor').optional().isInt({ min: 0 }).withMessage('Floor must be a non-negative integer'),
  body('equipment').optional().isString().withMessage('Equipment must be a string')
], (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can create classrooms' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, capacity, room_type, building, floor, equipment } = req.body;
    const db = getDatabase();
    
    // Check if classroom name already exists
    db.get(
      'SELECT id FROM classrooms WHERE name = ?',
      [name],
      (err, existingClassroom) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (existingClassroom) {
          return res.status(400).json({ error: 'Classroom name already exists' });
        }

        // Insert new classroom
        db.run(
          'INSERT INTO classrooms (name, capacity, room_type, building, floor, equipment) VALUES (?, ?, ?, ?, ?, ?)',
          [name, capacity, room_type, building, floor, equipment],
          function(err) {
            if (err) {
              console.error('Insert error:', err);
              return res.status(500).json({ error: 'Failed to create classroom' });
            }

            res.status(201).json({
              message: 'Classroom created successfully',
              classroom: {
                id: this.lastID,
                name,
                capacity,
                room_type,
                building,
                floor,
                equipment
              }
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('Create classroom error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update classroom
router.put('/:id', [
  authenticateToken,
  body('name').optional().notEmpty().withMessage('Name cannot be empty'),
  body('capacity').optional().isInt({ min: 1 }).withMessage('Capacity must be a positive integer'),
  body('room_type').optional().isIn(['classroom', 'laboratory', 'auditorium', 'seminar']).withMessage('Invalid room type'),
  body('building').optional().isString().withMessage('Building must be a string'),
  body('floor').optional().isInt({ min: 0 }).withMessage('Floor must be a non-negative integer'),
  body('equipment').optional().isString().withMessage('Equipment must be a string'),
  body('is_available').optional().isBoolean().withMessage('is_available must be a boolean')
], (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can update classrooms' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { name, capacity, room_type, building, floor, equipment, is_available } = req.body;
    const db = getDatabase();
    
    // Check if classroom exists
    db.get(
      'SELECT * FROM classrooms WHERE id = ?',
      [id],
      (err, existingClassroom) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (!existingClassroom) {
          return res.status(404).json({ error: 'Classroom not found' });
        }

        // Check if new name conflicts with existing classrooms
        if (name && name !== existingClassroom.name) {
          db.get(
            'SELECT id FROM classrooms WHERE name = ? AND id != ?',
            [name, id],
            (err, conflictClassroom) => {
              if (err) {
                console.error('Database error:', err);
                return res.status(500).json({ error: 'Database error occurred' });
              }

              if (conflictClassroom) {
                return res.status(400).json({ error: 'Classroom name already exists' });
              }

              // Update classroom
              updateClassroom();
            }
          );
        } else {
          updateClassroom();
        }

        function updateClassroom() {
          const updateFields = [];
          const updateValues = [];
          
          if (name) {
            updateFields.push('name = ?');
            updateValues.push(name);
          }
          if (capacity !== undefined) {
            updateFields.push('capacity = ?');
            updateValues.push(capacity);
          }
          if (room_type) {
            updateFields.push('room_type = ?');
            updateValues.push(room_type);
          }
          if (building !== undefined) {
            updateFields.push('building = ?');
            updateValues.push(building);
          }
          if (floor !== undefined) {
            updateFields.push('floor = ?');
            updateValues.push(floor);
          }
          if (equipment !== undefined) {
            updateFields.push('equipment = ?');
            updateValues.push(equipment);
          }
          if (is_available !== undefined) {
            updateFields.push('is_available = ?');
            updateValues.push(is_available);
          }
          
          if (updateFields.length === 0) {
            return res.status(400).json({ error: 'No fields to update' });
          }
          
          updateValues.push(id);
          
          db.run(
            `UPDATE classrooms SET ${updateFields.join(', ')} WHERE id = ?`,
            updateValues,
            function(err) {
              if (err) {
                console.error('Update error:', err);
                return res.status(500).json({ error: 'Failed to update classroom' });
              }

              res.json({
                message: 'Classroom updated successfully',
                classroom_id: id
              });
            }
          );
        }
      }
    );
  } catch (error) {
    console.error('Update classroom error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete classroom
router.delete('/:id', authenticateToken, (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can delete classrooms' });
    }

    const { id } = req.params;
    const db = getDatabase();
    
    // Check if classroom has associated schedules
    db.get(
      'SELECT COUNT(*) as count FROM schedules WHERE classroom_id = ?',
      [id],
      (err, scheduleCount) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (scheduleCount.count > 0) {
          return res.status(400).json({ 
            error: 'Cannot delete classroom with associated schedules' 
          });
        }

        // Delete classroom
        db.run(
          'DELETE FROM classrooms WHERE id = ?',
          [id],
          function(err) {
            if (err) {
              console.error('Delete error:', err);
              return res.status(500).json({ error: 'Failed to delete classroom' });
            }

            if (this.changes === 0) {
              return res.status(404).json({ error: 'Classroom not found' });
            }

            res.json({
              message: 'Classroom deleted successfully',
              classroom_id: id
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('Delete classroom error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
