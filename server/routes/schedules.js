const express = require('express');
const { body, validationResult } = require('express-validator');
const { getDatabase } = require('../database/init');
const GeneticScheduler = require('../services/scheduler');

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

// Generate optimized timetable
router.post('/generate', [
  authenticateToken,
  body('batch_id').isInt().withMessage('Valid batch ID is required'),
  body('constraints').optional().isObject().withMessage('Constraints must be an object')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { batch_id, constraints = {} } = req.body;
    const scheduler = new GeneticScheduler();
    
    // Generate timetable
    const timetable = await scheduler.generateTimetable(batch_id, constraints);
    
    res.json({
      message: 'Timetable generated successfully',
      timetable,
      status: 'pending_approval'
    });
  } catch (error) {
    console.error('Timetable generation error:', error);
    res.status(500).json({ 
      error: 'Failed to generate timetable',
      message: error.message 
    });
  }
});

// Save generated timetable
router.post('/save', [
  authenticateToken,
  body('batch_id').isInt().withMessage('Valid batch ID is required'),
  body('schedule').isArray().withMessage('Schedule must be an array'),
  body('constraints').optional().isObject().withMessage('Constraints must be an object')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { batch_id, schedule, constraints = {} } = req.body;
    const db = getDatabase();
    
    // Clear existing pending schedules for this batch
    db.run(
      'DELETE FROM schedules WHERE batch_id = ? AND status = "pending"',
      [batch_id],
      (err) => {
        if (err) {
          console.error('Delete error:', err);
          return res.status(500).json({ error: 'Failed to clear existing schedules' });
        }

        // Insert new schedules
        const insertPromises = schedule.map(classSlot => {
          return new Promise((resolve, reject) => {
            db.run(
              `INSERT INTO schedules (
                batch_id, subject_id, faculty_id, classroom_id, 
                day_of_week, start_time, end_time, schedule_type, 
                status, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                batch_id,
                classSlot.subject_id,
                classSlot.faculty_id,
                classSlot.classroom_id,
                classSlot.day,
                classSlot.start_time,
                classSlot.end_time,
                'regular',
                'pending',
                req.user.id
              ],
              function(err) {
                if (err) reject(err);
                else resolve(this.lastID);
              }
            );
          });
        });

        Promise.all(insertPromises)
          .then(() => {
            res.json({
              message: 'Timetable saved successfully',
              status: 'pending_approval',
              total_classes: schedule.length
            });
          })
          .catch(error => {
            console.error('Insert error:', error);
            res.status(500).json({ error: 'Failed to save timetable' });
          });
      }
    );
  } catch (error) {
    console.error('Save timetable error:', error);
    res.status(500).json({ error: 'Failed to save timetable' });
  }
});

// Get all schedules for a batch
router.get('/batch/:batchId', authenticateToken, (req, res) => {
  const { batchId } = req.params;
  const db = getDatabase();
  
  db.all(
    `SELECT s.*, 
            sub.name as subject_name, sub.code as subject_code,
            f.name as faculty_name, f.email as faculty_email,
            c.name as classroom_name, c.capacity, c.room_type,
            b.name as batch_name, b.semester, b.academic_year,
            u.username as created_by_name
     FROM schedules s
     JOIN subjects sub ON s.subject_id = sub.id
     JOIN faculty f ON s.faculty_id = f.id
     JOIN classrooms c ON s.classroom_id = c.id
     JOIN batches b ON s.batch_id = b.id
     JOIN users u ON s.created_by = u.id
     WHERE s.batch_id = ?
     ORDER BY s.day_of_week, s.start_time`,
    [batchId],
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      res.json({ schedules: rows });
    }
  );
});

// Get all pending schedules
router.get('/pending', authenticateToken, (req, res) => {
  const db = getDatabase();
  
  db.all(
    `SELECT s.*, 
            sub.name as subject_name, sub.code as subject_code,
            f.name as faculty_name, f.email as faculty_email,
            c.name as classroom_name, c.capacity, c.room_type,
            b.name as batch_name, b.semester, b.academic_year,
            d.name as department_name,
            u.username as created_by_name
     FROM schedules s
     JOIN subjects sub ON s.subject_id = sub.id
     JOIN faculty f ON s.faculty_id = f.id
     JOIN classrooms c ON s.classroom_id = c.id
     JOIN batches b ON s.batch_id = b.id
     JOIN departments d ON b.department_id = d.id
     JOIN users u ON s.created_by = u.id
     WHERE s.status = "pending"
     ORDER BY s.created_at DESC`,
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      res.json({ schedules: rows });
    }
  );
});

// Approve schedule
router.post('/approve/:scheduleId', [
  authenticateToken,
  body('status').isIn(['approved', 'rejected']).withMessage('Status must be approved or rejected'),
  body('comments').optional().isString().withMessage('Comments must be a string')
], (req, res) => {
  try {
    // Check if user has approval rights
    if (!['admin', 'approver'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions to approve schedules' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { scheduleId } = req.params;
    const { status, comments } = req.body;
    const db = getDatabase();
    
    db.run(
      `UPDATE schedules 
       SET status = ?, approved_by = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, req.user.id, scheduleId],
      function(err) {
        if (err) {
          console.error('Update error:', err);
          return res.status(500).json({ error: 'Failed to update schedule' });
        }

        if (this.changes === 0) {
          return res.status(404).json({ error: 'Schedule not found' });
        }

        res.json({
          message: `Schedule ${status} successfully`,
          schedule_id: scheduleId,
          status,
          approved_by: req.user.id
        });
      }
    );
  } catch (error) {
    console.error('Approve schedule error:', error);
    res.status(500).json({ error: 'Failed to approve schedule' });
  }
});

// Bulk approve schedules for a batch
router.post('/bulk-approve', [
  authenticateToken,
  body('batch_id').isInt().withMessage('Valid batch ID is required'),
  body('status').isIn(['approved', 'rejected']).withMessage('Status must be approved or rejected')
], (req, res) => {
  try {
    // Check if user has approval rights
    if (!['admin', 'approver'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions to approve schedules' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { batch_id, status } = req.body;
    const db = getDatabase();
    
    db.run(
      `UPDATE schedules 
       SET status = ?, approved_by = ?, updated_at = CURRENT_TIMESTAMP
       WHERE batch_id = ? AND status = "pending"`,
      [status, req.user.id, batch_id],
      function(err) {
        if (err) {
          console.error('Update error:', err);
          return res.status(500).json({ error: 'Failed to update schedules' });
        }

        res.json({
          message: `${this.changes} schedules ${status} successfully`,
          batch_id,
          status,
          updated_count: this.changes,
          approved_by: req.user.id
        });
      }
    );
  } catch (error) {
    console.error('Bulk approve error:', error);
    res.status(500).json({ error: 'Failed to bulk approve schedules' });
  }
});

// Get schedule statistics
router.get('/stats', authenticateToken, (req, res) => {
  const db = getDatabase();
  
  db.get(
    `SELECT 
       COUNT(*) as total_schedules,
       SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_schedules,
       SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_schedules,
       SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_schedules
     FROM schedules`,
    (err, stats) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      res.json({ statistics: stats });
    }
  );
});

// Get faculty workload
router.get('/faculty-workload/:facultyId', authenticateToken, (req, res) => {
  const { facultyId } = req.params;
  const db = getDatabase();
  
  db.all(
    `SELECT 
       s.day_of_week,
       s.start_time,
       s.end_time,
       sub.name as subject_name,
       b.name as batch_name,
       c.name as classroom_name,
       s.status
     FROM schedules s
     JOIN subjects sub ON s.subject_id = sub.id
     JOIN batches b ON s.batch_id = b.id
     JOIN classrooms c ON s.classroom_id = c.id
     WHERE s.faculty_id = ? AND s.status = "approved"
     ORDER BY s.day_of_week, s.start_time`,
    [facultyId],
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      // Calculate total hours
      const totalHours = rows.reduce((total, schedule) => {
        const start = new Date(`2000-01-01 ${schedule.start_time}`);
        const end = new Date(`2000-01-01 ${schedule.end_time}`);
        const duration = (end - start) / (1000 * 60 * 60); // Convert to hours
        return total + duration;
      }, 0);

      res.json({
        faculty_id: facultyId,
        schedules: rows,
        total_hours: totalHours,
        total_classes: rows.length
      });
    }
  );
});

// Get classroom utilization
router.get('/classroom-utilization/:classroomId', authenticateToken, (req, res) => {
  const { classroomId } = req.params;
  const db = getDatabase();
  
  db.all(
    `SELECT 
       s.day_of_week,
       s.start_time,
       s.end_time,
       sub.name as subject_name,
       b.name as batch_name,
       f.name as faculty_name,
       s.status
     FROM schedules s
     JOIN subjects sub ON s.subject_id = sub.id
     JOIN batches b ON s.batch_id = b.id
     JOIN faculty f ON s.faculty_id = f.id
     WHERE s.classroom_id = ? AND s.status = "approved"
     ORDER BY s.day_of_week, s.start_time`,
    [classroomId],
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error occurred' });
      }

      // Calculate utilization percentage
      const totalHours = rows.reduce((total, schedule) => {
        const start = new Date(`2000-01-01 ${schedule.start_time}`);
        const end = new Date(`2000-01-01 ${schedule.end_time}`);
        const duration = (end - start) / (1000 * 60 * 60);
        return total + duration;
      }, 0);

      const maxPossibleHours = 5 * 9; // 5 days * 9 hours (8 AM to 5 PM)
      const utilizationPercentage = (totalHours / maxPossibleHours) * 100;

      res.json({
        classroom_id: classroomId,
        schedules: rows,
        total_hours: totalHours,
        utilization_percentage: Math.round(utilizationPercentage * 100) / 100,
        total_classes: rows.length
      });
    }
  );
});

// Delete schedule
router.delete('/:scheduleId', authenticateToken, (req, res) => {
  const { scheduleId } = req.params;
  const db = getDatabase();
  
  // Only allow deletion of pending schedules
  db.run(
    'DELETE FROM schedules WHERE id = ? AND status = "pending"',
    [scheduleId],
    function(err) {
      if (err) {
        console.error('Delete error:', err);
        return res.status(500).json({ error: 'Failed to delete schedule' });
      }

      if (this.changes === 0) {
        return res.status(404).json({ error: 'Schedule not found or cannot be deleted' });
      }

      res.json({
        message: 'Schedule deleted successfully',
        schedule_id: scheduleId
      });
    }
  );
});

module.exports = router;
