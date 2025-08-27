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

// Get all users
router.get('/', authenticateToken, (req, res) => {
  // Check if user is admin
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }

  const db = getDatabase();
  
  db.all(
    `SELECT u.id, u.username, u.email, u.role, u.created_at, 
            d.name as department_name 
     FROM users u 
     LEFT JOIN departments d ON u.department_id = d.id 
     ORDER BY u.created_at DESC`,
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      res.json({ users: rows });
    }
  );
});

// Get user by ID
router.get('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const db = getDatabase();
  
  // Users can only view their own profile unless they're admin
  if (req.user.role !== 'admin' && req.user.id !== parseInt(id)) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  
  db.get(
    `SELECT u.id, u.username, u.email, u.role, u.created_at, 
            d.name as department_name 
     FROM users u 
     LEFT JOIN departments d ON u.department_id = d.id 
     WHERE u.id = ?`,
    [id],
    (err, row) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      if (!row) {
        return res.status(404).json({ error: 'User not found' });
      }

      res.json({ user: row });
    }
  );
});

// Update user
router.put('/:id', [
  authenticateToken,
  body('email').optional().isEmail().withMessage('Valid email is required'),
  body('role').optional().isIn(['admin', 'user', 'approver']).withMessage('Invalid role'),
  body('department_id').optional().isInt().withMessage('Department ID must be an integer')
], (req, res) => {
  try {
    // Check if user is admin or updating their own profile
    if (req.user.role !== 'admin' && req.user.id !== parseInt(req.params.id)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Only admins can change roles
    if (req.body.role && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can change user roles' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { email, role, department_id } = req.body;
    const db = getDatabase();
    
    // Check if user exists
    db.get(
      'SELECT * FROM users WHERE id = ?',
      [id],
      (err, existingUser) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error occurred' });
        }

        if (!existingUser) {
          return res.status(404).json({ error: 'User not found' });
        }

        // Update user
        const updateFields = [];
        const updateValues = [];
        
        if (email) {
          updateFields.push('email = ?');
          updateValues.push(email);
        }
        if (role) {
          updateFields.push('role = ?');
          updateValues.push(role);
        }
        if (department_id !== undefined) {
          updateFields.push('department_id = ?');
          updateValues.push(department_id);
        }
        
        if (updateFields.length === 0) {
          return res.status(400).json({ error: 'No fields to update' });
        }
        
        updateFields.push('updated_at = CURRENT_TIMESTAMP');
        updateValues.push(id);
        
        db.run(
          `UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`,
          updateValues,
          function(err) {
            if (err) {
              console.error('Update error:', err);
              return res.status(500).json({ error: 'Failed to update user' });
            }

            res.json({
              message: 'User updated successfully',
              user_id: id
            });
          }
        );
      }
    );
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete user
router.delete('/:id', authenticateToken, (req, res) => {
  try {
    // Check if user is admin
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can delete users' });
    }

    const { id } = req.params;
    
    // Prevent admin from deleting themselves
    if (req.user.id === parseInt(id)) {
      return res.status(400).json({ error: 'Cannot delete your own account' });
    }

    const db = getDatabase();
    
    db.run(
      'DELETE FROM users WHERE id = ?',
      [id],
      function(err) {
        if (err) {
          console.error('Delete error:', err);
          return res.status(500).json({ error: 'Failed to delete user' });
        }

        if (this.changes === 0) {
          return res.status(404).json({ error: 'User not found' });
        }

        res.json({
          message: 'User deleted successfully',
          user_id: id
        });
      }
    );
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
