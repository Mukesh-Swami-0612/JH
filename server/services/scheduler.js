const { getDatabase } = require('../database/init');

class GeneticScheduler {
  constructor() {
    this.db = getDatabase();
    this.populationSize = 100;
    this.generations = 200;
    this.mutationRate = 0.1;
    this.crossoverRate = 0.8;
  }

  // Generate optimized timetable
  async generateTimetable(batchId, constraints = {}) {
    try {
      // Get all required data
      const batch = await this.getBatch(batchId);
      const subjects = await this.getBatchSubjects(batchId);
      const faculty = await this.getAvailableFaculty();
      const classrooms = await this.getAvailableClassrooms();
      const existingSchedules = await this.getExistingSchedules(batchId);

      if (!batch || !subjects.length || !faculty.length || !classrooms.length) {
        throw new Error('Insufficient data for scheduling');
      }

      // Initialize population
      let population = this.initializePopulation(subjects, faculty, classrooms, batch);
      
      // Evolution process
      for (let generation = 0; generation < this.generations; generation++) {
        // Evaluate fitness
        const fitnessScores = population.map(individual => 
          this.calculateFitness(individual, constraints, existingSchedules)
        );

        // Selection
        const selected = this.selection(population, fitnessScores);
        
        // Crossover
        const offspring = this.crossover(selected);
        
        // Mutation
        this.mutation(offspring);
        
        // Replace population
        population = offspring;
      }

      // Get best solution
      const bestSolution = this.getBestSolution(population, constraints, existingSchedules);
      
      return this.formatTimetable(bestSolution, batch, subjects, faculty, classrooms);
    } catch (error) {
      console.error('Scheduling error:', error);
      throw error;
    }
  }

  // Initialize random population
  initializePopulation(subjects, faculty, classrooms, batch) {
    const population = [];
    
    for (let i = 0; i < this.populationSize; i++) {
      const individual = this.createRandomIndividual(subjects, faculty, classrooms, batch);
      population.push(individual);
    }
    
    return population;
  }

  // Create a random individual (timetable)
  createRandomIndividual(subjects, faculty, classrooms, batch) {
    const individual = [];
    const days = [1, 2, 3, 4, 5]; // Monday to Friday
    const timeSlots = this.generateTimeSlots();
    
    subjects.forEach(subject => {
      const weeklyHours = subject.hours_per_week;
      const classesPerWeek = Math.ceil(weeklyHours / 2); // Assuming 2-hour classes
      
      for (let i = 0; i < classesPerWeek; i++) {
        const day = days[Math.floor(Math.random() * days.length)];
        const timeSlot = timeSlots[Math.floor(Math.random() * timeSlots.length)];
        const facultyMember = this.getRandomFacultyForSubject(faculty, subject.id);
        const classroom = this.getRandomClassroom(classrooms, subject.subject_type);
        
        individual.push({
          subject_id: subject.id,
          faculty_id: facultyMember.id,
          classroom_id: classroom.id,
          day: day,
          start_time: timeSlot.start,
          end_time: timeSlot.end,
          batch_id: batch.id
        });
      }
    });
    
    return individual;
  }

  // Generate time slots
  generateTimeSlots() {
    const slots = [];
    const startHour = 8;
    const endHour = 17;
    const slotDuration = 2; // 2-hour slots
    
    for (let hour = startHour; hour < endHour - slotDuration + 1; hour++) {
      slots.push({
        start: `${hour.toString().padStart(2, '0')}:00`,
        end: `${(hour + slotDuration).toString().padStart(2, '0')}:00`
      });
    }
    
    return slots;
  }

  // Get random faculty for subject
  getRandomFacultyForSubject(faculty, subjectId) {
    const availableFaculty = faculty.filter(f => 
      f.subjects && f.subjects.some(s => s.id === subjectId)
    );
    
    if (availableFaculty.length === 0) {
      return faculty[Math.floor(Math.random() * faculty.length)];
    }
    
    return availableFaculty[Math.floor(Math.random() * availableFaculty.length)];
  }

  // Get random classroom
  getRandomClassroom(classrooms, subjectType) {
    let suitableClassrooms = classrooms;
    
    if (subjectType === 'laboratory') {
      suitableClassrooms = classrooms.filter(c => c.room_type === 'laboratory');
    } else if (subjectType === 'theory') {
      suitableClassrooms = classrooms.filter(c => c.room_type === 'classroom');
    }
    
    if (suitableClassrooms.length === 0) {
      suitableClassrooms = classrooms;
    }
    
    return suitableClassrooms[Math.floor(Math.random() * suitableClassrooms.length)];
  }

  // Calculate fitness score
  calculateFitness(individual, constraints, existingSchedules) {
    let fitness = 1000; // Start with high fitness
    
    // Check for conflicts
    fitness -= this.calculateConflictPenalty(individual);
    
    // Check for faculty workload
    fitness -= this.calculateFacultyWorkloadPenalty(individual);
    
    // Check for classroom utilization
    fitness -= this.calculateClassroomUtilizationPenalty(individual);
    
    // Check for time distribution
    fitness -= this.calculateTimeDistributionPenalty(individual);
    
    // Check for lunch break violations
    fitness -= this.calculateLunchBreakPenalty(individual, constraints);
    
    // Check for existing schedule conflicts
    fitness -= this.calculateExistingSchedulePenalty(individual, existingSchedules);
    
    return Math.max(0, fitness);
  }

  // Calculate conflict penalty
  calculateConflictPenalty(individual) {
    let penalty = 0;
    
    // Check for same faculty teaching multiple classes at same time
    const facultyTimeSlots = {};
    
    individual.forEach(classSlot => {
      const key = `${classSlot.faculty_id}_${classSlot.day}_${classSlot.start_time}`;
      if (facultyTimeSlots[key]) {
        penalty += 100; // High penalty for faculty conflict
      } else {
        facultyTimeSlots[key] = true;
      }
    });
    
    // Check for same classroom being used at same time
    const classroomTimeSlots = {};
    
    individual.forEach(classSlot => {
      const key = `${classSlot.classroom_id}_${classSlot.day}_${classSlot.start_time}`;
      if (classroomTimeSlots[key]) {
        penalty += 100; // High penalty for classroom conflict
      } else {
        classroomTimeSlots[key] = true;
      }
    });
    
    // Check for same batch having multiple classes at same time
    const batchTimeSlots = {};
    
    individual.forEach(classSlot => {
      const key = `${classSlot.batch_id}_${classSlot.day}_${classSlot.start_time}`;
      if (batchTimeSlots[key]) {
        penalty += 150; // Very high penalty for batch conflict
      } else {
        batchTimeSlots[key] = true;
      }
    });
    
    return penalty;
  }

  // Calculate faculty workload penalty
  calculateFacultyWorkloadPenalty(individual) {
    let penalty = 0;
    const facultyWorkload = {};
    
    individual.forEach(classSlot => {
      if (!facultyWorkload[classSlot.faculty_id]) {
        facultyWorkload[classSlot.faculty_id] = 0;
      }
      facultyWorkload[classSlot.faculty_id] += 2; // 2 hours per class
    });
    
    // Penalty for overworked faculty
    Object.values(facultyWorkload).forEach(hours => {
      if (hours > 40) {
        penalty += (hours - 40) * 5;
      }
    });
    
    return penalty;
  }

  // Calculate classroom utilization penalty
  calculateClassroomUtilizationPenalty(individual) {
    let penalty = 0;
    const classroomUsage = {};
    
    individual.forEach(classSlot => {
      if (!classroomUsage[classSlot.classroom_id]) {
        classroomUsage[classSlot.classroom_id] = 0;
      }
      classroomUsage[classSlot.classroom_id] += 2;
    });
    
    // Penalty for underutilized classrooms
    Object.values(classroomUsage).forEach(hours => {
      if (hours < 20) {
        penalty += (20 - hours) * 2;
      }
    });
    
    return penalty;
  }

  // Calculate time distribution penalty
  calculateTimeDistributionPenalty(individual) {
    let penalty = 0;
    const dailyClasses = {};
    
    individual.forEach(classSlot => {
      const key = `${classSlot.batch_id}_${classSlot.day}`;
      if (!dailyClasses[key]) {
        dailyClasses[key] = 0;
      }
      dailyClasses[key]++;
    });
    
    // Penalty for uneven distribution
    Object.values(dailyClasses).forEach(classCount => {
      if (classCount > 8) {
        penalty += (classCount - 8) * 10;
      }
    });
    
    return penalty;
  }

  // Calculate lunch break penalty
  calculateLunchBreakPenalty(individual, constraints) {
    let penalty = 0;
    const lunchStart = constraints.lunch_break_start || '12:00';
    const lunchEnd = constraints.lunch_break_end || '13:00';
    
    individual.forEach(classSlot => {
      if (classSlot.start_time >= lunchStart && classSlot.start_time < lunchEnd) {
        penalty += 50; // Penalty for scheduling during lunch
      }
    });
    
    return penalty;
  }

  // Calculate existing schedule penalty
  calculateExistingSchedulePenalty(individual, existingSchedules) {
    let penalty = 0;
    
    individual.forEach(newClass => {
      existingSchedules.forEach(existingClass => {
        if (newClass.day === existingClass.day_of_week &&
            newClass.start_time === existingClass.start_time &&
            (newClass.faculty_id === existingClass.faculty_id ||
             newClass.classroom_id === existingClass.classroom_id ||
             newClass.batch_id === existingClass.batch_id)) {
          penalty += 200; // High penalty for conflicts with existing schedule
        }
      });
    });
    
    return penalty;
  }

  // Selection (tournament selection)
  selection(population, fitnessScores) {
    const selected = [];
    const tournamentSize = 3;
    
    for (let i = 0; i < population.length; i++) {
      const tournament = [];
      const tournamentFitness = [];
      
      for (let j = 0; j < tournamentSize; j++) {
        const randomIndex = Math.floor(Math.random() * population.length);
        tournament.push(population[randomIndex]);
        tournamentFitness.push(fitnessScores[randomIndex]);
      }
      
      const winnerIndex = tournamentFitness.indexOf(Math.max(...tournamentFitness));
      selected.push(tournament[winnerIndex]);
    }
    
    return selected;
  }

  // Crossover
  crossover(selected) {
    const offspring = [];
    
    for (let i = 0; i < selected.length; i += 2) {
      if (i + 1 < selected.length) {
        const parent1 = selected[i];
        const parent2 = selected[i + 1];
        
        if (Math.random() < this.crossoverRate) {
          const [child1, child2] = this.performCrossover(parent1, parent2);
          offspring.push(child1, child2);
        } else {
          offspring.push(parent1, parent2);
        }
      } else {
        offspring.push(selected[i]);
      }
    }
    
    return offspring;
  }

  // Perform crossover between two parents
  performCrossover(parent1, parent2) {
    const crossoverPoint = Math.floor(Math.random() * parent1.length);
    
    const child1 = [...parent1.slice(0, crossoverPoint), ...parent2.slice(crossoverPoint)];
    const child2 = [...parent2.slice(0, crossoverPoint), ...parent1.slice(crossoverPoint)];
    
    return [child1, child2];
  }

  // Mutation
  mutation(offspring) {
    offspring.forEach(individual => {
      if (Math.random() < this.mutationRate) {
        this.mutateIndividual(individual);
      }
    });
  }

  // Mutate individual
  mutateIndividual(individual) {
    const mutationType = Math.random();
    
    if (mutationType < 0.3) {
      // Change time slot
      const randomClass = individual[Math.floor(Math.random() * individual.length)];
      const timeSlots = this.generateTimeSlots();
      const newTimeSlot = timeSlots[Math.floor(Math.random() * timeSlots.length)];
      randomClass.start_time = newTimeSlot.start;
      randomClass.end_time = newTimeSlot.end;
    } else if (mutationType < 0.6) {
      // Change classroom
      const randomClass = individual[Math.floor(Math.random() * individual.length)];
      // This would need access to classrooms data
    } else {
      // Change day
      const randomClass = individual[Math.floor(Math.random() * individual.length)];
      const days = [1, 2, 3, 4, 5];
      randomClass.day = days[Math.floor(Math.random() * days.length)];
    }
  }

  // Get best solution
  getBestSolution(population, constraints, existingSchedules) {
    let bestIndividual = population[0];
    let bestFitness = this.calculateFitness(bestIndividual, constraints, existingSchedules);
    
    population.forEach(individual => {
      const fitness = this.calculateFitness(individual, constraints, existingSchedules);
      if (fitness > bestFitness) {
        bestFitness = fitness;
        bestIndividual = individual;
      }
    });
    
    return bestIndividual;
  }

  // Format timetable for response
  formatTimetable(individual, batch, subjects, faculty, classrooms) {
    const timetable = {
      batch: batch,
      schedule: [],
      metadata: {
        total_classes: individual.length,
        fitness_score: this.calculateFitness(individual, {}, []),
        generated_at: new Date().toISOString()
      }
    };
    
    individual.forEach(classSlot => {
      const subject = subjects.find(s => s.id === classSlot.subject_id);
      const facultyMember = faculty.find(f => f.id === classSlot.faculty_id);
      const classroom = classrooms.find(c => c.id === classSlot.classroom_id);
      
      timetable.schedule.push({
        ...classSlot,
        subject_name: subject ? subject.name : 'Unknown',
        subject_code: subject ? subject.code : 'Unknown',
        faculty_name: facultyMember ? facultyMember.name : 'Unknown',
        classroom_name: classroom ? classroom.name : 'Unknown',
        day_name: this.getDayName(classSlot.day)
      });
    });
    
    // Sort by day and time
    timetable.schedule.sort((a, b) => {
      if (a.day !== b.day) return a.day - b.day;
      return a.start_time.localeCompare(b.start_time);
    });
    
    return timetable;
  }

  // Get day name
  getDayName(dayNumber) {
    const days = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    return days[dayNumber] || 'Unknown';
  }

  // Database helper methods
  async getBatch(batchId) {
    return new Promise((resolve, reject) => {
      this.db.get(
        'SELECT * FROM batches WHERE id = ?',
        [batchId],
        (err, row) => {
          if (err) reject(err);
          else resolve(row);
        }
      );
    });
  }

  async getBatchSubjects(batchId) {
    return new Promise((resolve, reject) => {
      this.db.all(
        'SELECT s.* FROM subjects s JOIN batches b ON s.department_id = b.department_id WHERE b.id = ?',
        [batchId],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }

  async getAvailableFaculty() {
    return new Promise((resolve, reject) => {
      this.db.all(
        `SELECT f.*, GROUP_CONCAT(fs.subject_id) as subject_ids 
         FROM faculty f 
         LEFT JOIN faculty_subjects fs ON f.id = fs.faculty_id 
         GROUP BY f.id`,
        (err, rows) => {
          if (err) reject(err);
          else {
            // Parse subject IDs
            rows.forEach(row => {
              if (row.subject_ids) {
                row.subjects = row.subject_ids.split(',').map(id => ({ id: parseInt(id) }));
              } else {
                row.subjects = [];
              }
            });
            resolve(rows);
          }
        }
      );
    });
  }

  async getAvailableClassrooms() {
    return new Promise((resolve, reject) => {
      this.db.all(
        'SELECT * FROM classrooms WHERE is_available = 1',
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }

  async getExistingSchedules(batchId) {
    return new Promise((resolve, reject) => {
      this.db.all(
        'SELECT * FROM schedules WHERE batch_id = ? AND status = "approved"',
        [batchId],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }
}

module.exports = GeneticScheduler;
