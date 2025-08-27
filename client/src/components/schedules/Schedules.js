import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import axios from 'axios';
import toast from 'react-hot-toast';
import {
  Plus,
  Calendar,
  Clock,
  Users,
  Building,
  BookOpen,
  CheckCircle,
  XCircle,
  Eye,
  Download,
  RefreshCw
} from 'lucide-react';

const Schedules = () => {
  const [batches, setBatches] = useState([]);
  const [selectedBatch, setSelectedBatch] = useState('');
  const [generatedTimetable, setGeneratedTimetable] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [showTimetable, setShowTimetable] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    fetchBatches();
    fetchSchedules();
  }, []);

  const fetchBatches = async () => {
    try {
      const response = await axios.get('/api/batches');
      setBatches(response.data.batches);
    } catch (error) {
      console.error('Failed to fetch batches:', error);
      toast.error('Failed to fetch batches');
    }
  };

  const fetchSchedules = async () => {
    try {
      setLoading(true);
      const response = await axios.get('/api/schedules/pending');
      setSchedules(response.data.schedules);
    } catch (error) {
      console.error('Failed to fetch schedules:', error);
      toast.error('Failed to fetch schedules');
    } finally {
      setLoading(false);
    }
  };

  const generateTimetable = async () => {
    if (!selectedBatch) {
      toast.error('Please select a batch first');
      return;
    }

    try {
      setGenerating(true);
      const response = await axios.post('/api/schedules/generate', {
        batch_id: parseInt(selectedBatch),
        constraints: {
          max_classes_per_day: 8,
          lunch_break_start: '12:00',
          lunch_break_end: '13:00'
        }
      });

      setGeneratedTimetable(response.data.timetable);
      setShowTimetable(true);
      toast.success('Timetable generated successfully!');
    } catch (error) {
      console.error('Failed to generate timetable:', error);
      toast.error(error.response?.data?.error || 'Failed to generate timetable');
    } finally {
      setGenerating(false);
    }
  };

  const saveTimetable = async () => {
    if (!generatedTimetable) return;

    try {
      setLoading(true);
      await axios.post('/api/schedules/save', {
        batch_id: parseInt(selectedBatch),
        schedule: generatedTimetable.schedule,
        constraints: {}
      });

      toast.success('Timetable saved successfully!');
      setShowTimetable(false);
      setGeneratedTimetable(null);
      fetchSchedules();
    } catch (error) {
      console.error('Failed to save timetable:', error);
      toast.error('Failed to save timetable');
    } finally {
      setLoading(false);
    }
  };

  const approveSchedule = async (scheduleId, status) => {
    try {
      await axios.post(`/api/schedules/approve/${scheduleId}`, {
        status,
        comments: status === 'approved' ? 'Approved by admin' : 'Rejected by admin'
      });

      toast.success(`Schedule ${status} successfully`);
      fetchSchedules();
    } catch (error) {
      console.error('Failed to update schedule:', error);
      toast.error('Failed to update schedule');
    }
  };

  const bulkApprove = async (status) => {
    if (!selectedBatch) {
      toast.error('Please select a batch first');
      return;
    }

    try {
      setLoading(true);
      await axios.post('/api/schedules/bulk-approve', {
        batch_id: parseInt(selectedBatch),
        status
      });

      toast.success(`All schedules ${status} successfully`);
      fetchSchedules();
    } catch (error) {
      console.error('Failed to bulk update schedules:', error);
      toast.error('Failed to bulk update schedules');
    } finally {
      setLoading(false);
    }
  };

  const getDayName = (dayNumber) => {
    const days = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    return days[dayNumber] || 'Unknown';
  };

  const exportTimetable = () => {
    if (!generatedTimetable) return;

    const csvContent = [
      ['Day', 'Time', 'Subject', 'Faculty', 'Classroom', 'Batch'],
      ...generatedTimetable.schedule.map(schedule => [
        getDayName(schedule.day),
        `${schedule.start_time} - ${schedule.end_time}`,
        schedule.subject_name,
        schedule.faculty_name,
        schedule.classroom_name,
        generatedTimetable.batch.name
      ])
    ].map(row => row.join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timetable_${generatedTimetable.batch.name}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-gray-200 pb-4">
        <h1 className="text-3xl font-bold text-gray-900">Class Schedules</h1>
        <p className="mt-2 text-gray-600">
          Generate and manage optimized class timetables using intelligent scheduling algorithms.
        </p>
      </div>

      {/* Timetable Generation */}
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-medium text-gray-900">Generate New Timetable</h3>
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="form-label">Select Batch</label>
              <select
                value={selectedBatch}
                onChange={(e) => setSelectedBatch(e.target.value)}
                className="form-input"
              >
                <option value="">Choose a batch...</option>
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name} - Semester {batch.semester}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                onClick={generateTimetable}
                disabled={!selectedBatch || generating}
                className="btn btn-primary w-full disabled:opacity-50"
              >
                {generating ? (
                  <div className="flex items-center">
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Generating...
                  </div>
                ) : (
                  <div className="flex items-center">
                    <Calendar className="h-4 w-4 mr-2" />
                    Generate Timetable
                  </div>
                )}
              </button>
            </div>
            <div className="flex items-end">
              <button
                onClick={() => setShowTimetable(false)}
                className="btn btn-outline w-full"
              >
                <Eye className="h-4 w-4 mr-2" />
                View Existing
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Generated Timetable */}
      {showTimetable && generatedTimetable && (
        <div className="card">
          <div className="card-header">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium text-gray-900">
                Generated Timetable - {generatedTimetable.batch.name}
              </h3>
              <div className="flex space-x-2">
                <button
                  onClick={exportTimetable}
                  className="btn btn-outline btn-sm"
                >
                  <Download className="h-4 w-4 mr-2" />
                  Export CSV
                </button>
                <button
                  onClick={saveTimetable}
                  disabled={loading}
                  className="btn btn-success btn-sm"
                >
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Save Timetable
                </button>
              </div>
            </div>
          </div>
          <div className="card-body">
            <div className="mb-4 p-4 bg-blue-50 rounded-lg">
              <div className="flex items-center text-blue-800">
                <Calendar className="h-5 w-5 mr-2" />
                <span className="font-medium">Timetable Summary</span>
              </div>
              <div className="mt-2 text-sm text-blue-700">
                <p>Total Classes: {generatedTimetable.metadata.total_classes}</p>
                <p>Fitness Score: {generatedTimetable.metadata.fitness_score}</p>
                <p>Generated: {new Date(generatedTimetable.metadata.generated_at).toLocaleString()}</p>
              </div>
            </div>

            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Time</th>
                    <th>Subject</th>
                    <th>Faculty</th>
                    <th>Classroom</th>
                  </tr>
                </thead>
                <tbody>
                  {generatedTimetable.schedule.map((schedule, index) => (
                    <tr key={index}>
                      <td className="font-medium">{getDayName(schedule.day)}</td>
                      <td>
                        <div className="flex items-center">
                          <Clock className="h-4 w-4 mr-2 text-gray-400" />
                          {schedule.start_time} - {schedule.end_time}
                        </div>
                      </td>
                      <td>
                        <div>
                          <div className="font-medium">{schedule.subject_name}</div>
                          <div className="text-sm text-gray-500">{schedule.subject_code}</div>
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center">
                          <Users className="h-4 w-4 mr-2 text-gray-400" />
                          {schedule.faculty_name}
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center">
                          <Building className="h-4 w-4 mr-2 text-gray-400" />
                          {schedule.classroom_name}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Pending Schedules */}
      <div className="card">
        <div className="card-header">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium text-gray-900">Pending Schedules</h3>
            <div className="flex space-x-2">
              {user?.role === 'admin' && (
                <>
                  <button
                    onClick={() => bulkApprove('approved')}
                    disabled={loading}
                    className="btn btn-success btn-sm"
                  >
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Approve All
                  </button>
                  <button
                    onClick={() => bulkApprove('rejected')}
                    disabled={loading}
                    className="btn btn-danger btn-sm"
                  >
                    <XCircle className="h-4 w-4 mr-2" />
                    Reject All
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="card-body">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="spinner"></div>
            </div>
          ) : schedules.length > 0 ? (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Faculty</th>
                    <th>Batch</th>
                    <th>Classroom</th>
                    <th>Day</th>
                    <th>Time</th>
                    <th>Created By</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {schedules.map((schedule) => (
                    <tr key={schedule.id}>
                      <td>
                        <div>
                          <div className="font-medium">{schedule.subject_name}</div>
                          <div className="text-sm text-gray-500">{schedule.subject_code}</div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <div className="font-medium">{schedule.faculty_name}</div>
                          <div className="text-sm text-gray-500">{schedule.faculty_email}</div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <div className="font-medium">{schedule.batch_name}</div>
                          <div className="text-sm text-gray-500">Semester {schedule.semester}</div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <div className="font-medium">{schedule.classroom_name}</div>
                          <div className="text-sm text-gray-500">Capacity: {schedule.capacity}</div>
                        </div>
                      </td>
                      <td>{getDayName(schedule.day_of_week)}</td>
                      <td>
                        {schedule.start_time} - {schedule.end_time}
                      </td>
                      <td className="text-sm text-gray-500">{schedule.created_by_name}</td>
                      <td>
                        {user?.role === 'admin' && (
                          <div className="flex space-x-2">
                            <button
                              onClick={() => approveSchedule(schedule.id, 'approved')}
                              className="btn btn-success btn-sm"
                            >
                              <CheckCircle className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => approveSchedule(schedule.id, 'rejected')}
                              className="btn btn-danger btn-sm"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-8">
              <Calendar className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">No pending schedules</h3>
              <p className="mt-1 text-sm text-gray-500">
                All schedules have been processed or no schedules exist yet.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Schedules;
