# -*- coding: utf-8 -*-
# database.py
# Модуль для роботи з базою даних SQLite та визначення моделей SQLAlchemy.
# Усі коментарі написані українською мовою.

import os
from datetime import datetime, date
from sqlalchemy import create_engine, Column, Integer, String, Boolean, Float, ForeignKey, Date, DateTime, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship, synonym

# Отримуємо шлях до поточної директорії та створюємо файл бази даних поруч
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE_URL = f"sqlite:///{os.path.join(BASE_DIR, 'diploma.db')}"

# Створюємо підключення (двигун) до бази даних SQLite
# check_same_thread=False потрібен для коректної роботи SQLite в багатопотоковому режимі FastAPI
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

# Створюємо фабрику сесій для роботи з базою
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Декларативна база для опису моделей
Base = declarative_base()

class Staff(Base):
    """
    Модель таблиці tblStaff (Викладачі та Адміністрація коледжу).
    """
    __tablename__ = "tblStaff"

    id = Column(Integer, primary_key=True, index=True)
    login = Column(String, unique=True, index=True, nullable=False) # Логін (наприклад, прізвище або admin)
    password_hash = Column(String, nullable=False)                 # Хеш пароля для входу
    full_name = Column(String, nullable=False)                     # Повне ім'я (ПІБ)
    role = Column(String, nullable=False)                          # Роль користувача (наприклад, 'admin' або 'teacher')

    # Обернені зв'язки для зв'язаних таблиць
    news = relationship("News", back_populates="author", foreign_keys="[News.author_id]")
    subjects = relationship("Subject", back_populates="teacher")

class Specialization(Base):
    """
    Модель таблиці tblSpecialization (Спеціальності коледжу).
    """
    __tablename__ = "tblSpecialization"

    id = Column("ID", Integer, primary_key=True, index=True)
    code = Column("Code", Integer, unique=True, nullable=False)  # Код спеціальності (наприклад, 123)
    name = Column("Name", String, nullable=False)                # Назва спеціальності

    # Синоніми для доступу в PascalCase
    ID = synonym("id")
    Code = synonym("code")
    Name = synonym("name")

    groups = relationship("Group", back_populates="specialization")

class Group(Base):
    """
    Модель таблиці tblGroup (Навчальні групи).
    """
    __tablename__ = "tblGroup"

    id = Column("ID", Integer, primary_key=True, index=True)
    name = Column("Name", String, unique=True, nullable=False)  # Назва групи (наприклад, КСМ-32)
    specialization_id = Column("SpecializationID", Integer, ForeignKey("tblSpecialization.ID"), nullable=False)

    # Синоніми для доступу в PascalCase
    ID = synonym("id")
    Name = synonym("name")
    SpecializationID = synonym("specialization_id")

    specialization = relationship("Specialization", back_populates="groups")

class Student(Base):
    """
    Модель таблиці tblStudent (Студенти заочного відділення).
    Студенти використовують особливий логін: [Рік вступу][Номер курсу/спеціальності][Номер у журналі].
    Наприклад, 20263207.
    """
    __tablename__ = "tblStudent"

    id = Column(Integer, primary_key=True, index=True)
    login = Column(String(8), unique=True, index=True, nullable=False) # Кастомний логін (8 символів)
    password_hash = Column(String, nullable=False)                     # Хеш пароля для входу
    full_name = Column(String, nullable=False)                         # Повне ім'я (ПІБ)
    specialization = Column(String, nullable=False)                    # Спеціальність (наприклад, 'КСМ')
    course = Column(Integer, nullable=False)                           # Курс (1-4)
    group_name = Column(String, nullable=False)                        # Назва навчальної групи
    admission_year = Column(Integer, nullable=False)                   # Рік вступу
    journal_number = Column(Integer, nullable=False)                   # Порядковий номер у журналі

    # Обернені зв'язки для оцінок, відвідуваності та заяв про пропуск
    grades = relationship("Grade", back_populates="student")
    attendance = relationship("Attendance", back_populates="student")
    absence_requests = relationship("AbsenceRequest", back_populates="student")
    
    # Зв'язки для новин (коментарі та реакції)
    comments = relationship("Comment", back_populates="student")
    reactions = relationship("Reaction", back_populates="student")

class Subject(Base):
    """
    Модель таблиці tblSubject (Навчальні предмети).
    """
    __tablename__ = "tblSubject"

    id = Column("ID", Integer, primary_key=True, index=True)
    name = Column("Name", String, nullable=False)                              # Назва предмету
    teacher_id = Column("TeacherID", Integer, ForeignKey("tblStaff.id"), nullable=True) # Зовнішній ключ на викладача (збережено для сумісності)

    # Синоніми для доступу в PascalCase
    ID = synonym("id")
    Name = synonym("name")
    TeacherID = synonym("teacher_id")

    # Зв'язки
    teacher = relationship("Staff", back_populates="subjects")
    grades = relationship("Grade", back_populates="subject")
    attendance = relationship("Attendance", back_populates="subject")

class Teacher(Base):
    """
    Модель таблиці tblTeacher (Викладачі).
    """
    __tablename__ = "tblTeacher"

    id = Column("ID", Integer, ForeignKey("tblStaff.id"), primary_key=True)
    full_name = Column("PIB", String, nullable=False)                     # ПІБ викладача

    # Синоніми для доступу в PascalCase
    ID = synonym("id")
    PIB = synonym("full_name")

    # Зв'язок з обліковим записом Staff
    staff = relationship("Staff", foreign_keys=[id])

class TeacherGroupSubject(Base):
    """
    Таблиця зв'язку tblTeacherGroupSubject (Хто, де і що викладає).
    """
    __tablename__ = "tblTeacherGroupSubject"

    teacher_id = Column("TeacherID", Integer, ForeignKey("tblTeacher.ID"), primary_key=True)
    group_id = Column("GroupID", Integer, ForeignKey("tblGroup.ID"), primary_key=True)
    subject_id = Column("SubjectID", Integer, ForeignKey("tblSubject.ID"), primary_key=True)

    # Синоніми для доступу в PascalCase
    TeacherID = synonym("teacher_id")
    GroupID = synonym("group_id")
    SubjectID = synonym("subject_id")

    teacher = relationship("Teacher")
    group = relationship("Group")
    subject = relationship("Subject")

class Grade(Base):
    """
    Модель таблиці tblGrades (Оцінки студентів).
    """
    __tablename__ = "tblGrades"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("tblStudent.id"), nullable=False) # Студент, який отримав оцінку
    subject_id = Column(Integer, ForeignKey("tblSubject.ID"), nullable=False) # Предмет
    grade = Column(Integer, nullable=True)                                    # Оцінка (може бути відсутня, якщо це лише ДЗ)
    date_earned = Column(Date, default=date.today, nullable=False)            # Дата проведення заняття
    homework = Column(Text, nullable=True)                                    # Домашнє завдання

    # Зв'язки
    student = relationship("Student", back_populates="grades")
    subject = relationship("Subject", back_populates="grades")

class Attendance(Base):
    """
    Модель таблиці tblAttendance (Облік відвідуваності студентів).
    """
    __tablename__ = "tblAttendance"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("tblStudent.id"), nullable=False) # Студент
    subject_id = Column(Integer, ForeignKey("tblSubject.ID"), nullable=False) # Предмет (заняття)
    date = Column(Date, default=date.today, nullable=False)                    # Дата заняття
    status = Column(String(2), nullable=False)                                # Статус присутнього: 'н' (без поважної причини), 'п' (з поважної причини)

    # Додаткові поля для збереження інформації про поважну причину пропуску (хвороба тощо)
    absence_reason      = Column(String(50), nullable=True)                  # Категорія причини (illness, family, other)
    absence_description = Column(Text, nullable=True)                        # Детальний опис пропуску
    absence_file_name   = Column(String, nullable=True)                      # Ім'я підтверджуючого документа
    absence_request_id  = Column(Integer, ForeignKey("tblAbsenceRequests.id"), nullable=True) # Посилання на запит

    # Зв'язки
    student = relationship("Student", back_populates="attendance")
    subject = relationship("Subject", back_populates="attendance")

class News(Base):
    """
    Модель таблиці tblNews (Оголошення та новини коледжу).
    """
    __tablename__ = "tblNews"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)                                     # Заголовок новини
    content = Column(Text, nullable=False)                                     # Повний текст новини
    published_date = Column(DateTime, default=datetime.utcnow, nullable=False) # Дата та час публікації
    author_id = Column(Integer, ForeignKey("tblStaff.id"), nullable=False)     # Автор оголошення (адміністратор/викладач)
    staff_id = Column(Integer, ForeignKey("tblStaff.id"), nullable=True)       # Зв'язок з викладачем (для RBAC)

    # Зв'язки
    author = relationship("Staff", foreign_keys=[author_id], back_populates="news")
    staff = relationship("Staff", foreign_keys=[staff_id])
    comments = relationship("Comment", back_populates="news", cascade="all, delete-orphan")
    reactions = relationship("Reaction", back_populates="news", cascade="all, delete-orphan")

class Comment(Base):
    """
    Модель таблиці tblComments (Коментарі до новин).
    """
    __tablename__ = "tblComments"

    id = Column(Integer, primary_key=True, index=True)
    news_id = Column(Integer, ForeignKey("tblNews.id"), nullable=False)
    student_id = Column(Integer, ForeignKey("tblStudent.id"), nullable=False)
    text = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    news = relationship("News", back_populates="comments")
    student = relationship("Student", back_populates="comments")

class Reaction(Base):
    """
    Модель таблиці tblReactions (Реакції на новини).
    Один студент може мати лише одну реакцію на одну новину (перевіряється в API).
    """
    __tablename__ = "tblReactions"

    id = Column(Integer, primary_key=True, index=True)
    news_id = Column(Integer, ForeignKey("tblNews.id"), nullable=False)
    student_id = Column(Integer, ForeignKey("tblStudent.id"), nullable=False)
    reaction_type = Column(String(20), nullable=False) # 'happy', 'angry', 'sad'

    news = relationship("News", back_populates="reactions")
    student = relationship("Student", back_populates="reactions")

class Homework(Base):
    """
    Модель таблиці tblHomework (Стрічка домашніх завдань для групи).
    """
    __tablename__ = "tblHomework"

    id = Column(Integer, primary_key=True, index=True)
    subject_id = Column(Integer, ForeignKey("tblSubject.ID"), nullable=False)
    group_name = Column(String, nullable=False)
    date = Column(Date, nullable=False)
    text = Column(Text, nullable=False)
    staff_id = Column(Integer, ForeignKey("tblStaff.id"), nullable=True)       # Зв'язок з викладачем (для RBAC)
    
    subject = relationship("Subject")
    staff = relationship("Staff")

class AbsenceRequest(Base):
    """
    Модель таблиці tblAbsenceRequests (Заяви студентів про причину пропуску).
    Кожний запис жорстко прив'язаний до студента, який подав заяву (автовизначення через сесію).
    """
    __tablename__ = "tblAbsenceRequests"

    id          = Column(Integer, primary_key=True, index=True)                         # Унікальний ідентифікатор заяви
    student_id  = Column(Integer, ForeignKey("tblStudent.id"), nullable=False)          # Студент, який подав заяву
    absence_date= Column(Date, nullable=False)                                          # Дата пропуску
    reason      = Column(String(50), nullable=False)                                    # Категорія причини (наприклад, 'illness', 'family', 'other')
    description = Column(Text, nullable=True)                                           # Додатковий опис від студента (необов'язково)
    file_name   = Column(String, nullable=True)                                         # Ім'я завантаженого файлу/довідки (необов'язково)
    status      = Column(String(30), default="На розгляді", nullable=False)            # Поточний статус заяви
    submitted_at= Column(DateTime, default=datetime.utcnow, nullable=False)             # Дата та час подачі заяви

    # Зв'язок із таблицею студентів
    student = relationship("Student", back_populates="absence_requests")

class Schedule(Base):
    """
    Модель таблиці tblSchedule (Розклад занять).
    """
    __tablename__ = "tblSchedule"

    id = Column("ID", Integer, primary_key=True, index=True)
    group_id = Column("GroupID", Integer, ForeignKey("tblGroup.ID"), nullable=False)
    subject_id = Column("SubjectID", Integer, ForeignKey("tblSubject.ID"), nullable=False)
    teacher_id = Column("TeacherID", Integer, ForeignKey("tblTeacher.ID"), nullable=False)
    day_of_week = Column("DayOfWeek", Integer, nullable=False) # 1-5 (Понеділок - П'ятниця)
    lesson_number = Column("LessonNumber", Integer, nullable=False) # 1-4 (Номер пари)
    room = Column("Room", String, nullable=True) # Номер аудиторії

    # Синоніми для доступу в PascalCase
    ID = synonym("id")
    GroupID = synonym("group_id")
    SubjectID = synonym("subject_id")
    TeacherID = synonym("teacher_id")
    DayOfWeek = synonym("day_of_week")
    LessonNumber = synonym("lesson_number")
    Room = synonym("room")

    # Зв'язки
    group = relationship("Group")
    subject = relationship("Subject")
    teacher = relationship("Teacher")

class Notification(Base):
    """
    Модель таблиці tblNotifications (Сповіщення для студентів).
    """
    __tablename__ = "tblNotifications"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("tblStudent.id"), nullable=False)
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    type = Column(String(50)) # 'grade', 'attendance', 'homework', 'system'
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    student = relationship("Student")

def get_db():
    """
    Функція-генератор для отримання сесії бази даних (Dependency Injection у FastAPI).
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
