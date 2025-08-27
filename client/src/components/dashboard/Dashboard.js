import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import axios from 'axios';
import {
  Users,
  BookOpen,
  GraduationCap,
  Building,
  Calendar,
  Clock,
  TrendingUp,
  AlertCircle,
  Plus,
  Eye
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

const Dashboard = () => {
  const [stats, setStats] = useState(null);
  const [recentSchedules, setRecentSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [statsResponse, schedulesResponse] = await Promise.all([
        axios.get('/api/schedules/stats'),
        axios.get('/api/schedules/pending')
      ]);

      setStats(statsResponse.data.statistics);
      setRecentSchedules(schedulesResponse.data.schedules.slice(0, 5));
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const quickActions = [
    {
      name: 'Generate Timetable',
      description: 'Create optimized class schedules',
      icon: Calendar,
      href: '/schedules',
      color: 'bg-primary-500 hover:bg-primary-600'
    },
    {
      name: 'View Schedules',
      description: 'Browse existing timetables',
      icon: Eye,
      href: '/schedules',
      color: 'bg-success-500 hover:bg-success-600'
    },
    {
      name: 'Manage Faculty',
      description: 'Add or update faculty members',
      icon: Users,
      href: '/faculty',
      color: 'bg-warning-500 hover:bg-warning-600',
      adminOnly: true
    },
    {
      name: 'Add Subject',
      description: 'Create new academic subjects',
      icon: BookOpen,
      href: '/subjects',
      color: 'bg-secondary-500 hover:bg-secondary-600',
      adminOnly: true
    }
  ];

  const chartData = stats ? [
    { name: 'Pending', value: stats.pending_schedules, color: '#f59e0b' },
    { name: 'Approved', value: stats.approved_schedules, color: '#10b981' },
    { name: 'Rejected', value: stats.rejected_schedules, color: '#ef4444' }
  ] : [];

  const COLORS = ['#f59e0b', '#10b981', '#ef4444'];

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-gray-200 pb-4">
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-2 text-gray-600">
          Welcome back, {user?.username}! Here's an overview of your class scheduling platform.
        </p>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="card">
          <div className="card-body">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-primary-100 rounded-lg flex items-center justify-center">
                  <Calendar className="h-5 w-5 text-primary-600" />
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Total Schedules</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {stats?.total_schedules || 0}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-warning-100 rounded-lg flex items-center justify-center">
                  <Clock className="h-5 w-5 text-warning-600" />
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Pending Approval</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {stats?.pending_schedules || 0}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-success-100 rounded-lg flex items-center justify-center">
                  <TrendingUp className="h-5 w-5 text-success-600" />
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Approved</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {stats?.approved_schedules || 0}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-danger-100 rounded-lg flex items-center justify-center">
                  <AlertCircle className="h-5 w-5 text-danger-600" />
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Rejected</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {stats?.rejected_schedules || 0}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Charts and Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Schedule Status Chart */}
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-medium text-gray-900">Schedule Status Distribution</h3>
          </div>
          <div className="card-body">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-medium text-gray-900">Quick Actions</h3>
          </div>
          <div className="card-body">
            <div className="space-y-3">
              {quickActions.map((action) => {
                if (action.adminOnly && user?.role !== 'admin') return null;
                
                const Icon = action.icon;
                return (
                  <button
                    key={action.name}
                    onClick={() => navigate(action.href)}
                    className={`w-full p-4 rounded-lg text-left transition-all duration-200 ${action.color} text-white hover:shadow-lg transform hover:scale-105`}
                  >
                    <div className="flex items-center">
                      <Icon className="h-6 w-6 mr-3" />
                      <div>
                        <h4 className="font-medium">{action.name}</h4>
                        <p className="text-sm opacity-90">{action.description}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Schedules */}
      <div className="card">
        <div className="card-header">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium text-gray-900">Recent Schedules</h3>
            <button
              onClick={() => navigate('/schedules')}
              className="btn btn-outline btn-sm"
            >
              View All
            </button>
          </div>
        </div>
        <div className="card-body">
          {recentSchedules.length > 0 ? (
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
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSchedules.map((schedule) => (
                    <tr key={schedule.id}>
                      <td>
                        <div>
                          <div className="font-medium text-gray-900">{schedule.subject_name}</div>
                          <div className="text-sm text-gray-500">{schedule.subject_code}</div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <div className="font-medium text-gray-900">{schedule.faculty_name}</div>
                          <div className="text-sm text-gray-500">{schedule.faculty_email}</div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <div className="font-medium text-gray-900">{schedule.batch_name}</div>
                          <div className="text-sm text-gray-500">Semester {schedule.semester}</div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <div className="font-medium text-gray-900">{schedule.classroom_name}</div>
                          <div className="text-sm text-gray-500">Capacity: {schedule.capacity}</div>
                        </div>
                      </td>
                      <td className="text-gray-900">{schedule.day_name}</td>
                      <td className="text-gray-900">
                        {schedule.start_time} - {schedule.end_time}
                      </td>
                      <td>
                        <span className={`badge ${
                          schedule.status === 'approved' ? 'badge-success' :
                          schedule.status === 'pending' ? 'badge-warning' :
                          'badge-danger'
                        }`}>
                          {schedule.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-8">
              <Calendar className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">No schedules yet</h3>
              <p className="mt-1 text-sm text-gray-500">
                Get started by creating your first class schedule.
              </p>
              <div className="mt-6">
                <button
                  onClick={() => navigate('/schedules')}
                  className="btn btn-primary"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create Schedule
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
