# 🎓 Class Scheduler Platform

A comprehensive, intelligent class scheduling platform designed for higher education institutions. This platform addresses the complex challenges of manual timetable preparation by providing an automated, optimized solution using advanced genetic algorithms.

## 🌟 Features

### Core Functionality
- **Intelligent Timetable Generation**: Uses genetic algorithms to create conflict-free, optimized class schedules
- **Multi-Department Support**: Handle multiple academic departments with different requirements
- **Faculty Management**: Comprehensive faculty profiles with workload tracking and subject expertise
- **Classroom Management**: Track classroom availability, capacity, and equipment requirements
- **Subject Management**: Manage academic subjects with credit hours and weekly requirements
- **Batch Management**: Organize students into batches by semester and academic year

### Advanced Features
- **Conflict Resolution**: Automatically detects and resolves scheduling conflicts
- **Workload Optimization**: Ensures balanced distribution of teaching hours among faculty
- **Resource Utilization**: Maximizes classroom and laboratory usage efficiency
- **Approval Workflow**: Multi-level approval system for timetable changes
- **Export Capabilities**: Generate timetables in various formats (CSV, PDF)
- **Real-time Updates**: Live dashboard with schedule statistics and monitoring

### User Management
- **Role-based Access Control**: Admin, Faculty, and Approver roles
- **Secure Authentication**: JWT-based authentication system
- **User Profiles**: Personalized dashboards and settings

## 🏗️ Architecture

### Backend
- **Node.js** with **Express.js** framework
- **SQLite** database (easily migratable to PostgreSQL/MySQL)
- **JWT** authentication and authorization
- **RESTful API** design with comprehensive validation
- **Genetic Algorithm Engine** for timetable optimization

### Frontend
- **React.js** with **TypeScript** support
- **Tailwind CSS** for modern, responsive design
- **React Router** for navigation
- **Axios** for API communication
- **Recharts** for data visualization
- **React Hook Form** for form management

### Key Components
```
├── server/
│   ├── routes/           # API endpoints
│   ├── services/         # Business logic (scheduler engine)
│   ├── database/         # Database initialization and schema
│   └── middleware/       # Authentication and validation
├── client/
│   ├── components/       # React components
│   ├── contexts/         # React contexts (auth, state)
│   ├── services/         # API services
│   └── styles/          # CSS and Tailwind configuration
```

## 🚀 Getting Started

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn package manager

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd class-scheduler-platform
   ```

2. **Install dependencies**
   ```bash
   # Install backend dependencies
   npm install
   
   # Install frontend dependencies
   cd client
   npm install
   cd ..
   ```

3. **Environment Setup**
   ```bash
   # Create .env file in server directory
   cp .env.example .env
   
   # Configure environment variables
   JWT_SECRET=your-secret-key-here
   PORT=5000
   NODE_ENV=development
   ```

4. **Start the application**
   ```bash
   # Development mode (runs both backend and frontend)
   npm run dev
   
   # Or run separately:
   npm run server    # Backend only
   npm run client    # Frontend only
   ```

5. **Access the application**
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:5000
   - Default credentials: `admin` / `admin123`

## 📊 Database Schema

### Core Tables
- **users**: System users with role-based access
- **departments**: Academic departments
- **faculty**: Faculty members with expertise areas
- **subjects**: Academic subjects and requirements
- **batches**: Student batches by semester
- **classrooms**: Available classrooms and facilities
- **schedules**: Generated class schedules
- **faculty_subjects**: Many-to-many faculty-subject relationships

### Sample Data
The system comes pre-loaded with:
- Sample departments (CSE, EEE, MECH, CIVIL)
- Sample faculty members
- Sample subjects and classrooms
- Default admin user

## 🔧 Configuration

### Scheduling Parameters
- **Population Size**: 100 individuals per generation
- **Generations**: 200 evolution cycles
- **Mutation Rate**: 10% mutation probability
- **Crossover Rate**: 80% crossover probability

### Constraints
- Maximum classes per day: 8
- Working hours: 8:00 AM - 5:00 PM
- Lunch break: 12:00 PM - 1:00 PM
- Faculty workload: Maximum 40 hours per week

## 📱 Usage Guide

### For Administrators
1. **Setup Departments**: Create and configure academic departments
2. **Manage Faculty**: Add faculty members with subject expertise
3. **Configure Subjects**: Set up subjects with credit hours and weekly requirements
4. **Create Batches**: Organize students into semester-based batches
5. **Manage Classrooms**: Configure available classrooms and facilities
6. **Generate Timetables**: Use the genetic algorithm to create optimal schedules
7. **Approve Schedules**: Review and approve generated timetables

### For Faculty
1. **View Schedules**: Access personal teaching schedules
2. **Check Workload**: Monitor weekly teaching hours
3. **Request Changes**: Submit schedule modification requests

### For Approvers
1. **Review Pending**: Examine schedules awaiting approval
2. **Bulk Operations**: Approve or reject multiple schedules
3. **Conflict Resolution**: Address scheduling conflicts

## 🧠 Genetic Algorithm Engine

### How It Works
1. **Initialization**: Creates random population of timetable solutions
2. **Fitness Evaluation**: Scores each solution based on constraints
3. **Selection**: Chooses best solutions for reproduction
4. **Crossover**: Combines parent solutions to create offspring
5. **Mutation**: Randomly modifies solutions to maintain diversity
6. **Evolution**: Repeats process for multiple generations
7. **Optimization**: Returns the best solution found

### Fitness Function
- **Conflict Penalties**: High penalties for double-booking
- **Workload Balance**: Ensures faculty aren't overworked
- **Resource Utilization**: Optimizes classroom usage
- **Time Distribution**: Balances daily class loads
- **Constraint Compliance**: Respects lunch breaks and working hours

## 🔒 Security Features

- **JWT Authentication**: Secure token-based authentication
- **Role-based Access Control**: Granular permissions system
- **Input Validation**: Comprehensive request validation
- **SQL Injection Protection**: Parameterized queries
- **CORS Configuration**: Secure cross-origin requests
- **Password Hashing**: Bcrypt password encryption

## 📈 Performance Features

- **Database Indexing**: Optimized query performance
- **Connection Pooling**: Efficient database connections
- **Caching**: Intelligent data caching strategies
- **Compression**: Response compression for faster loading
- **Error Handling**: Comprehensive error management
- **Logging**: Detailed application logging

## 🧪 Testing

### API Testing
```bash
# Test backend endpoints
npm run test:api

# Test specific routes
npm run test:auth
npm run test:schedules
```

### Frontend Testing
```bash
# Test React components
cd client
npm test

# Run test coverage
npm run test:coverage
```

## 🚀 Deployment

### Production Build
```bash
# Build frontend
cd client
npm run build

# Start production server
npm start
```

### Environment Variables
```bash
NODE_ENV=production
PORT=5000
JWT_SECRET=your-production-secret
CLIENT_URL=https://yourdomain.com
```

### Docker Support
```bash
# Build Docker image
docker build -t class-scheduler .

# Run container
docker run -p 5000:5000 class-scheduler
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- **NEP 2020**: Inspired by India's National Education Policy requirements
- **Genetic Algorithms**: Based on evolutionary computation principles
- **Modern Web Technologies**: Built with cutting-edge web development tools
- **Educational Institutions**: Designed for real-world academic needs

## 📞 Support

For support and questions:
- Create an issue in the GitHub repository
- Contact the development team
- Check the documentation wiki

## 🔮 Future Enhancements

- **Mobile Application**: React Native mobile app
- **AI Integration**: Machine learning for better scheduling
- **Calendar Integration**: Sync with Google Calendar, Outlook
- **Multi-language Support**: Internationalization features
- **Advanced Analytics**: Detailed reporting and insights
- **API Extensions**: Third-party integrations
- **Cloud Deployment**: AWS, Azure, Google Cloud support

---

**Built with ❤️ for better education management**
