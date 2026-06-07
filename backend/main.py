# -*- coding: utf-8 -*-
# main.py
# Головний файл додатку FastAPI, який ініціалізує базу даних,
# наповнює її тестовими даними та роздає статичні файли фронтенду.
# Усі коментарі написані українською мовою.

import os
from datetime import datetime, date, timedelta
from fastapi import FastAPI, Depends, HTTPException, Request, Response, Cookie
from fastapi.responses import JSONResponse, FileResponse, StreamingResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
import io
import csv
import json
import openpyxl
import hmac
import hashlib
from pydantic import BaseModel
from sqlalchemy.orm import Session
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Optional
import shutil
from starlette.responses import FileResponse, StreamingResponse
from backend import settings
from passlib.context import CryptContext

SECRET_KEY = "my_super_secret_diploma_key_2026"

def sign_cookie(value: str) -> str:
    signature = hmac.new(SECRET_KEY.encode(), value.encode(), hashlib.sha256).hexdigest()
    return f"{value}.{signature}"

def verify_cookie(signed_value: str) -> str:
    if not signed_value or "." not in signed_value:
        return None
    value, signature = signed_value.split(".", 1)
    expected = hmac.new(SECRET_KEY.encode(), value.encode(), hashlib.sha256).hexdigest()
    if hmac.compare_digest(signature, expected):
        return value
    return None


from backend.database import engine, Base, SessionLocal, get_db, Staff, Student, Subject, Grade, Attendance, News, AbsenceRequest, Comment, Reaction, Homework, Group, Schedule, Notification, TeacherGroupSubject, Teacher

# Контекст для безпечного хешування паролів
pwd_context = CryptContext(schemes=["sha256_crypt"], deprecated="auto")

# Створюємо екземпляр додатку FastAPI
app = FastAPI(
    title="Інформаційна система контролю успішності студентів заочного відділення",
    description="Система розроблена для дипломного проекту КСМ"
)

# Дозволяємо CORS для розробки (наприклад, Live Server на порту 5500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5500", "http://localhost:5500", "http://127.0.0.1:8000", "http://localhost:8000", "http://localhost:3000"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Визначаємо абсолютні шляхи до папки фронтенду
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(os.path.dirname(BASE_DIR), "frontend")
STATIC_DIR = os.path.join(FRONTEND_DIR, "static")

# Перевіряємо та автоматично створюємо необхідні папки
os.makedirs(STATIC_DIR, exist_ok=True)
os.makedirs(os.path.join(STATIC_DIR, "css"), exist_ok=True)
os.makedirs(os.path.join(STATIC_DIR, "js"), exist_ok=True)
os.makedirs(os.path.join(STATIC_DIR, "images"), exist_ok=True)

# Монтуємо папку static для віддачі CSS, JS та зображень
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

@app.on_event("startup")
def startup_event():
    """
    Ініціалізація бази даних при запуску додатка.
    Створює структуру таблиць якщо вони ще не існують.
    Наповнення даними виконується окремо через seed.py.
    """
    # Крок 1: Створюємо всі таблиці (якщо вони ще не існують)
    Base.metadata.create_all(bind=engine)
    print("БД: таблиці створено (або вже існували).")

    db = SessionLocal()
    try:
        student_count = db.query(Student).count()
        staff_count   = db.query(Staff).count()
        grades_count  = db.query(Grade).count()
        news_count    = db.query(News).count()
        print(
            f"БД: студентів={student_count}, staff={staff_count}, "
            f"оцінок={grades_count}, новин={news_count}."
        )
        if student_count == 0:
            print("БД ПОРОЖНЯ! База даних має бути наповнена перед використанням.")
    except Exception as e:
        print(f"КРИТИЧНА ПОМИЛКА startup_event: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()


# ----------------- РОУТИНГ ДЛЯ СТАТИЧНИХ СТОРІНОК HTML -----------------

@app.get("/")
@app.get("/home.html")
def read_home(session_user: str = Cookie(None)):
    if not verify_cookie(session_user):
        return RedirectResponse(url="/login.html", status_code=303)
    return FileResponse(os.path.join(FRONTEND_DIR, "home.html"))

@app.get("/news.html")
def read_news(session_user: str = Cookie(None)):
    if not verify_cookie(session_user):
        return RedirectResponse(url="/login.html", status_code=303)
    return FileResponse(os.path.join(FRONTEND_DIR, "news.html"))

@app.get("/grade.html")
def read_grade(session_user: str = Cookie(None)):
    if not verify_cookie(session_user):
        return RedirectResponse(url="/login.html", status_code=303)
    return FileResponse(os.path.join(FRONTEND_DIR, "grade.html"))

@app.get("/schedule.html")
def read_calendar(session_user: str = Cookie(None)):
    if not verify_cookie(session_user):
        return RedirectResponse(url="/login.html", status_code=303)
    return FileResponse(os.path.join(FRONTEND_DIR, "schedule.html"))

@app.get("/calendar.html")
def redirect_calendar():
    return RedirectResponse(url="/schedule.html", status_code=308)

@app.get("/attendance.html")
def read_attendance(session_user: str = Cookie(None)):
    if not verify_cookie(session_user):
        return RedirectResponse(url="/login.html", status_code=303)
    return FileResponse(os.path.join(FRONTEND_DIR, "attendance.html"))

@app.get("/absence_form.html")
def read_absence_form(session_user: str = Cookie(None)):
    """
    Відображає сторінку форми для пояснення причини пропуску занять.
    Доступна лише авторизованим користувачам.
    """
    if not verify_cookie(session_user):
        return RedirectResponse(url="/login.html", status_code=303)
    return FileResponse(os.path.join(FRONTEND_DIR, "absence_form.html"))

@app.get("/admin_dashboard.html")
def read_admin_dashboard(session_user: str = Cookie(None)):
    """
    Відображає панель керування для персоналу (викладачі, менеджери, адміни).
    """
    if not verify_cookie(session_user):
        return RedirectResponse(url="/login.html", status_code=303)
    return FileResponse(os.path.join(FRONTEND_DIR, "admin_dashboard.html"))


@app.get("/login")
@app.get("/login.html")
def read_login(session_user: str = Cookie(None)):
    if verify_cookie(session_user):
        return RedirectResponse(url="/home.html", status_code=303)
    file_path = os.path.join(FRONTEND_DIR, "login.html")
    print(f"DEBUG: trying to read file: {file_path}")
    print(f"DEBUG: does it exist? {os.path.exists(file_path)}")
    return FileResponse(file_path)

# ----------------- API ЕНДПОЇНТИ ДЛЯ АВТОРИЗАЦІЇ -----------------

class LoginRequest(BaseModel):
    login: str
    password: str

@app.post("/api/auth/login")
def auth_login(req: LoginRequest, response: Response, db: Session = Depends(get_db)):
    """
    Ендпоінт для авторизації користувача (студента або адміністратора/викладача).
    """
    # Завантажуємо глобальні налаштування
    global_settings = settings.load_settings()

    # Спочатку шукаємо в таблиці студентів
    student = db.query(Student).filter(Student.login == req.login).first()
    if student:
        if global_settings.get("maintenance_mode", False):
            raise HTTPException(status_code=403, detail="Система тимчасово недоступна (технічне обслуговування).")
        if pwd_context.verify(req.password, student.password_hash):
            response.set_cookie(key="session_user", value=sign_cookie(student.login), httponly=True, max_age=86400 * 7)
            return {"Status": "success", "Role": "student", "Redirect": "home.html"}
    
    # Якщо не знайдено, шукаємо в таблиці персоналу
    staff = db.query(Staff).filter(Staff.login == req.login).first()
    if staff:
        if global_settings.get("maintenance_mode", False) and staff.role not in ["admin", "manager"]:
            raise HTTPException(status_code=403, detail="Система тимчасово недоступна (технічне обслуговування). Вхід дозволено лише адміністраторам.")
        if pwd_context.verify(req.password, staff.password_hash):
            response.set_cookie(key="session_user", value=sign_cookie(staff.login), httponly=True, max_age=86400 * 7)
            return {"Status": "success", "Role": staff.role, "Redirect": "home.html"}
            
    raise HTTPException(status_code=400, detail="Неправильний логін або пароль")

@app.post("/api/auth/logout")
def auth_logout(response: Response):
    """
    Ендпоінт для виходу з системи (очищення кукі).
    """
    response.delete_cookie(key="session_user")
    return {"status": "success"}

# ----------------- ДОПОМІЖНІ ФУНКЦІЇ ДЛЯ СЕСІЇ -----------------

def get_current_user_login(session_user: str = Cookie(None)):
    """
    Отримує логін користувача з кукі сесії.
    """
    login = verify_cookie(session_user)
    if not login:
        raise HTTPException(status_code=401, detail="Неавторизовано")
    return login

def get_current_student_db(db: Session, login: str):
    """
    Повертає об'єкт студента за його логіном.
    """
    student = db.query(Student).filter(Student.login == login).first()
    if not student:
        raise HTTPException(status_code=401, detail="Студента не знайдено")
    return student

def get_active_student(db: Session, session_user: str = None):
    """
    Отримує активного студента за його кукі-сесією.
    Якщо кукі-сесія порожня або студент з таким логіном не знайдений, 
    видає помилку 401.
    """
    login = verify_cookie(session_user) if session_user else None
    if login:
        student = db.query(Student).filter(Student.login == login).first()
        if student:
            return student
    raise HTTPException(status_code=401, detail="Неавторизовано або студент не знайдений")

def get_active_staff(db: Session, session_user: str = None):
    """
    Отримує активного співробітника за його кукі-сесією.
    """
    login = verify_cookie(session_user) if session_user else None
    if not login:
        raise HTTPException(status_code=401, detail="Неавторизовано")
    staff = db.query(Staff).filter(Staff.login == login).first()
    if not staff:
        raise HTTPException(status_code=403, detail="Доступ заборонено. Тільки для персоналу.")
    return staff

# ----------------- API ЕНДПОЇНТИ ДЛЯ ОТРИМАННЯ ДАНИХ З БД -----------------

@app.get("/api/student/current")
def get_current_student(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Повертає інформацію про поточного авторизованого студента (або першого з бази).
    """
    student = get_active_student(db, session_user)
    return {
        "ID": student.id,
        "Login": student.login,
        "FullName": student.full_name,
        "Specialization": student.specialization,
        "Course": student.course,
        "GroupName": student.group_name,
        "AdmissionYear": student.admission_year,
        "JournalNumber": student.journal_number
    }

@app.get("/api/staff/current")
def get_current_staff(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Повертає інформацію про поточного співробітника та його роль.
    """
    staff = get_active_staff(db, session_user)
    
    return {
        "id": staff.id,
        "login": staff.login,
        "full_name": staff.full_name,
        "role": staff.role
    }

@app.get("/api/admin/stats")
def get_admin_stats(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Повертає загальну статистику системи для дашборду менеджера та адміна.
    """
    if not session_user:
        raise HTTPException(status_code=401, detail="Неавторизовано")
    staff = get_active_staff(db, session_user)
    if not staff or staff.role not in ['manager', 'admin']:
        raise HTTPException(status_code=403, detail="Доступ заборонено. Потрібен рівень Manager або Admin.")
    
    student_count = db.query(Student).count()
    teacher_count = db.query(Staff).filter(Staff.role == 'teacher').count()
    subject_count = db.query(Subject).count()
    
    return {
        "students": student_count,
        "teachers": teacher_count,
        "subjects": subject_count
    }

@app.get("/api/grades/current")
def get_current_grades(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Повертає структуровані дані про оцінки та заняття поточного авторизованого студента.
    """
    try:
        student = get_active_student(db, session_user)
        from sqlalchemy.orm import joinedload
        grades = db.query(Grade).options(joinedload(Grade.subject).joinedload(Subject.teacher)).filter(Grade.student_id == student.id).all()
        homeworks = db.query(Homework).options(joinedload(Homework.staff)).filter(Homework.group_name == student.group_name).all()
        
        total_sum = 0
        total_count = 0
        total_excellent = 0
        
        subjects_data = {}
        
        group = db.query(Group).filter(Group.Name == student.group_name).first()
        current_subjects = set()
        if group:
            schedule_subjects = db.query(Schedule).options(joinedload(Schedule.subject)).filter(Schedule.GroupID == group.ID).all()
            for s in schedule_subjects:
                if s.subject:
                    current_subjects.add(s.subject.Name)

        def init_subj(s_name):
            if s_name not in subjects_data:
                subjects_data[s_name] = {"grades_sum": 0, "grades_count": 0, "grades_list": [], "lessons_map": {}, "is_current": s_name in current_subjects}

        # Додаємо всі предмети з розкладу поточної групи (щоб вони відображалися навіть без оцінок)
        for s_name in current_subjects:
            init_subj(s_name)

        for g in grades:
            s_name = g.subject.name
            init_subj(s_name)
            d_str = g.date_earned.strftime("%Y-%m-%d")
            if d_str not in subjects_data[s_name]["lessons_map"]:
                subjects_data[s_name]["lessons_map"][d_str] = {
                    "date": d_str,
                    "grade": g.grade,
                    "homework": None,
                    "teacher_name": g.subject.teacher.full_name if g.subject.teacher else "Невідомий викладач"
                }
            else:
                subjects_data[s_name]["lessons_map"][d_str]["grade"] = g.grade

            if g.grade is not None:
                total_sum += g.grade
                total_count += 1
                if g.grade == 5:
                    total_excellent += 1
                subjects_data[s_name]["grades_sum"] += g.grade
                subjects_data[s_name]["grades_count"] += 1
                subjects_data[s_name]["grades_list"].append(g.grade)

        for hw in homeworks:
            s_name = hw.subject.name
            init_subj(s_name)
            d_str = hw.date.strftime("%Y-%m-%d")
            teacher_name = hw.staff.full_name if hw.staff else (hw.subject.teacher.full_name if hw.subject.teacher else "Невідомий викладач")
            if d_str not in subjects_data[s_name]["lessons_map"]:
                subjects_data[s_name]["lessons_map"][d_str] = {
                    "date": d_str,
                    "grade": None,
                    "homework": hw.text,
                    "teacher_name": teacher_name
                }
            else:
                subjects_data[s_name]["lessons_map"][d_str]["homework"] = hw.text
                subjects_data[s_name]["lessons_map"][d_str]["teacher_name"] = teacher_name
                
        for s_name, data in subjects_data.items():
            l_list = list(data.pop("lessons_map").values())
            l_list.sort(key=lambda x: x["date"], reverse=True)
            data["lessons"] = l_list
                
        # Формуємо фінальний JSON
        response_data = {
            "TotalAverage": round(total_sum / total_count, 2) if total_count > 0 else 0.0,
            "TotalGradesCount": total_count,
            "TotalExcellentCount": total_excellent,
            "Subjects": {}
        }
        
        for subj_name, data in subjects_data.items():
            subj_avg = round(data["grades_sum"] / data["grades_count"], 2) if data["grades_count"] > 0 else 0.0
            
            pascal_lessons = []
            for l in sorted(data["lessons"], key=lambda x: x["date"], reverse=True):
                pascal_lessons.append({
                    "Date": l["date"],
                    "Grade": l["grade"],
                    "Homework": l["homework"],
                    "TeacherName": l["teacher_name"]
                })
                
            response_data["Subjects"][subj_name] = {
                "SubjectAverage": subj_avg,
                "MaxGrade": max(data["grades_list"]) if data["grades_list"] else None,
                "MinGrade": min(data["grades_list"]) if data["grades_list"] else None,
                "IsCurrentGroup": data.get("is_current", False),
                "Lessons": pascal_lessons
            }
            
        print("ГЕНЕРОВАНИЙ JSON:", response_data)
        return response_data
    except Exception as e:
        print(f"ПОМИЛКА БЕКЕНДУ: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail="Внутрішня помилка сервера при формуванні оцінок")

@app.get("/api/attendance/current")
def get_current_attendance(
    start_date: str = None,
    end_date: str = None,
    db: Session = Depends(get_db),
    session_user: str = Cookie(None)
):
    """
    Повертає записи про відвідуваність поточного авторизованого студента із фільтрацією за датами.
    """
    student = get_active_student(db, session_user)
    query = db.query(Attendance).filter(Attendance.student_id == student.id)
    
    if start_date:
        try:
            start_dt = datetime.strptime(start_date, "%Y-%m-%d").date()
            query = query.filter(Attendance.date >= start_dt)
        except ValueError:
            pass
            
    if end_date:
        try:
            end_dt = datetime.strptime(end_date, "%Y-%m-%d").date()
            query = query.filter(Attendance.date <= end_dt)
        except ValueError:
            pass

    attendance = query.all()
    return [
        {
            "ID": a.id,
            "Subject": a.subject.name,
            "Date": a.date.strftime("%d.%m.%Y"),
            "Status": a.status
        } for a in attendance
    ]

# ----------------- РОУТИНГ ДЛЯ ВЧИТЕЛІВ (ОЦІНКИ ТА ВІДВІДУВАНІСТЬ) -----------------

@app.get("/api/teacher/dashboard_stats")
def get_teacher_dashboard_stats(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    if not session_user:
        raise HTTPException(status_code=401, detail="Неавторизовано")
    staff = get_active_staff(db, session_user)
    if not staff or staff.role not in ['teacher', 'manager', 'admin']:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
    
    from sqlalchemy import func
    subjects = db.query(Subject).filter(Subject.teacher_id == staff.id).all()
    subject_ids = [s.id for s in subjects]
    
    grades_stats = db.query(
        Grade.subject_id,
        func.avg(Grade.grade).label('avg_grade')
    ).filter(Grade.subject_id.in_(subject_ids), Grade.grade.isnot(None)).group_by(Grade.subject_id).all()
    
    absences_stats = db.query(
        Attendance.subject_id,
        func.count(Attendance.id).label('absences')
    ).filter(Attendance.subject_id.in_(subject_ids), Attendance.status == 'н').group_by(Attendance.subject_id).all()
    
    avg_map = {g.subject_id: g.avg_grade for g in grades_stats}
    abs_map = {a.subject_id: a.absences for a in absences_stats}
    
    stats = []
    total_absences = 0
    for subj in subjects:
        avg_grade = avg_map.get(subj.id, 0)
        absences = abs_map.get(subj.id, 0)
        total_absences += absences
        
        stats.append({
            "subject_id": subj.id,
            "subject_name": subj.name,
            "avg_grade": round(avg_grade, 2),
            "absences": absences
        })
        
    return {
        "subjects": stats,
        "total_absences_all": total_absences
    }

class GradeSubmitRequest(BaseModel):
    student_id: int
    subject_id: int
    grade: int
    date: str
    homework: str = None

class HomeworkSubmitRequest(BaseModel):
    subject_id: int
    group_name: str
    date: str
    text: str

class AttendanceSubmitRequest(BaseModel):
    student_id: int
    subject_id: int
    date: str
    status: str

@app.get("/api/teacher/subjects")
def get_teacher_subjects(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    if not session_user:
        raise HTTPException(status_code=401, detail="Неавторизовано")
    staff = get_active_staff(db, session_user)
    if not staff or staff.role not in ['teacher', 'manager', 'admin']:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
    
    if staff.role == 'admin' or staff.role == 'manager':
        subjects = db.query(Subject).all()
    else:
        subjects = db.query(Subject).filter(Subject.teacher_id == staff.id).all()
        
    return [{"id": s.id, "name": s.name} for s in subjects]

@app.get("/api/teacher/students")
def get_students_for_grading(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    if not session_user:
        raise HTTPException(status_code=401, detail="Неавторизовано")
    staff = get_active_staff(db, session_user)
    if not staff or staff.role not in ["teacher", "manager", "admin"]:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
    
    query = db.query(Student)
    if staff.role == 'teacher':
        taught_groups = db.query(Group).join(TeacherGroupSubject, Group.ID == TeacherGroupSubject.GroupID).filter(TeacherGroupSubject.TeacherID == staff.id).all()
        group_names = [g.name for g in taught_groups]
        query = query.filter(Student.group_name.in_(group_names))
        
    students = query.order_by(Student.group_name, Student.full_name).all()
    
    groups = {}
    for st in students:
        if st.group_name not in groups:
            groups[st.group_name] = []
        groups[st.group_name].append({
            "id": st.id,
            "full_name": st.full_name,
            "journal_number": st.journal_number
        })
    
    return groups

@app.post("/api/teacher/grades")
def submit_grade(req: GradeSubmitRequest, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    
    if staff.role == 'teacher':
        student = db.query(Student).filter(Student.id == req.student_id).first()
        if not student:
            raise HTTPException(status_code=404, detail="Студента не знайдено")
        group = db.query(Group).filter(Group.Name == student.group_name).first()
        if not group:
            raise HTTPException(status_code=400, detail="Групу студента не знайдено")
        teaching_record = db.query(TeacherGroupSubject).filter(
            TeacherGroupSubject.TeacherID == staff.id,
            TeacherGroupSubject.GroupID == group.ID,
            TeacherGroupSubject.SubjectID == req.subject_id
        ).first()
        if not teaching_record:
            raise HTTPException(status_code=403, detail="Ви не маєте доступу до виставлення оцінок цій групі з цього предмету.")
            
    try:
        date_obj = datetime.strptime(req.date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Невірний формат дати (YYYY-MM-DD)")
        
    global_settings = settings.load_settings()
    if global_settings.get("block_old_grades", False) and staff.role not in ["admin", "manager"]:
        if (datetime.today().date() - date_obj).days > 7:
            raise HTTPException(status_code=403, detail="Редагування оцінок старше 7 днів заборонено глобальними налаштуваннями.")

        
    existing_grade = db.query(Grade).filter(
        Grade.student_id == req.student_id,
        Grade.subject_id == req.subject_id,
        Grade.date_earned == date_obj
    ).first()
    
    if existing_grade:
        existing_grade.grade = req.grade
        if req.homework:
            existing_grade.homework = req.homework
    else:
        new_grade = Grade(
            student_id=req.student_id,
            subject_id=req.subject_id,
            grade=req.grade,
            date_earned=date_obj,
            homework=req.homework
        )
        db.add(new_grade)
        
    if req.homework:
        student = db.query(Student).filter(Student.id == req.student_id).first()
        if student:
            existing_hw = db.query(Homework).filter(
                Homework.subject_id == req.subject_id,
                Homework.group_name == student.group_name,
                Homework.date == date_obj
            ).first()
            if existing_hw:
                if existing_hw.staff_id != staff.id and staff.role not in ['admin', 'manager']:
                    raise HTTPException(status_code=403, detail="Доступ заборонено. Ви можете редагувати тільки свої записи.")
                existing_hw.text = req.homework
            else:
                new_hw = Homework(
                    subject_id=req.subject_id,
                    group_name=student.group_name,
                    date=date_obj,
                    text=req.homework,
                    staff_id=staff.id
                )
                db.add(new_hw)

    if req.grade is not None:
        subject = db.query(Subject).filter(Subject.ID == req.subject_id).first()
        if subject:
            notif = Notification(
                student_id=req.student_id,
                title="Оцінка!",
                message=f"Виставлено оцінку {req.grade} з предмету '{subject.name}' за {req.date}.",
                type="grade"
            )
            db.add(notif)

    db.commit()
    return {"status": "success", "message": "Оцінку збережено!"}

@app.get("/api/teacher/homeworks")
def get_teacher_homeworks(group_name: str, subject_id: int, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    get_active_staff(db, session_user)
    from sqlalchemy.orm import joinedload
    hws = db.query(Homework).options(joinedload(Homework.staff)).filter(
        Homework.group_name == group_name,
        Homework.subject_id == subject_id
    ).order_by(Homework.date.desc()).all()
    return [{
        "id": h.id, 
        "date": h.date.strftime("%Y-%m-%d"), 
        "text": h.text,
        "teacher_name": h.staff.full_name if h.staff else "Невідомий викладач",
        "staff_id": h.staff_id
    } for h in hws]

@app.get("/api/teacher/homework")
def get_single_homework(group_name: str, subject_id: int, date: str, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    get_active_staff(db, session_user)
    try:
        date_obj = datetime.strptime(date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Невірний формат дати (YYYY-MM-DD)")
    
    hw = db.query(Homework).filter(
        Homework.group_name == group_name,
        Homework.subject_id == subject_id,
        Homework.date == date_obj
    ).first()
    
    return {"homework": hw.text if hw else ""}

@app.post("/api/teacher/homeworks")
def submit_homework(req: HomeworkSubmitRequest, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    
    if staff.role == 'teacher':
        group = db.query(Group).filter(Group.Name == req.group_name).first()
        if not group:
            raise HTTPException(status_code=400, detail="Групу не знайдено")
        teaching_record = db.query(TeacherGroupSubject).filter(
            TeacherGroupSubject.TeacherID == staff.id,
            TeacherGroupSubject.GroupID == group.ID,
            TeacherGroupSubject.SubjectID == req.subject_id
        ).first()
        if not teaching_record:
            raise HTTPException(status_code=403, detail="Ви не маєте доступу до виставлення ДЗ цій групі з цього предмету.")
            
    try:
        date_obj = datetime.strptime(req.date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Невірний формат дати")
    existing_hw = db.query(Homework).filter(
        Homework.subject_id == req.subject_id,
        Homework.group_name == req.group_name,
        Homework.date == date_obj
    ).first()
    if existing_hw:
        if existing_hw.staff_id != staff.id and staff.role not in ['admin', 'manager']:
            raise HTTPException(status_code=403, detail="Доступ заборонено. Ви можете редагувати тільки свої записи.")
        existing_hw.text = req.text
    else:
        new_hw = Homework(
            subject_id=req.subject_id, 
            group_name=req.group_name, 
            date=date_obj, 
            text=req.text,
            staff_id=staff.id
        )
        db.add(new_hw)
    
    # Sync with matching Grade.homework fields for students of this group
    students = db.query(Student).filter(Student.group_name == req.group_name).all()
    student_ids = [s.id for s in students]
    if student_ids:
        db.query(Grade).filter(
            Grade.subject_id == req.subject_id,
            Grade.date_earned == date_obj,
            Grade.student_id.in_(student_ids)
        ).update({Grade.homework: req.text}, synchronize_session=False)

    subject = db.query(Subject).filter(Subject.ID == req.subject_id).first()
    if subject and student_ids:
        notifs = [
            Notification(
                student_id=sid,
                title="Нове домашнє завдання!",
                message=f"Додано або оновлено ДЗ з предмету '{subject.name}' (дата: {req.date}).",
                type="homework"
            ) for sid in student_ids
        ]
        db.add_all(notifs)

    db.commit()
    return {"status": "success"}

@app.delete("/api/teacher/homeworks/{hw_id}")
def delete_homework(hw_id: int, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    hw = db.query(Homework).filter(Homework.id == hw_id).first()
    if hw:
        if hw.staff_id != staff.id and staff.role not in ['admin', 'manager']:
            raise HTTPException(status_code=403, detail="Доступ заборонено. Ви можете видаляти тільки свої записи.")
            
        # Clear matching Grade.homework fields for students of this group
        students = db.query(Student).filter(Student.group_name == hw.group_name).all()
        student_ids = [s.id for s in students]
        if student_ids:
            db.query(Grade).filter(
                Grade.subject_id == hw.subject_id,
                Grade.date_earned == hw.date,
                Grade.student_id.in_(student_ids)
            ).update({Grade.homework: None}, synchronize_session=False)

        db.delete(hw)
        db.commit()
    return {"status": "success"}

class HomeworkUpdateRequest(BaseModel):
    text: str

@app.put("/api/teacher/homeworks/{hw_id}")
def update_homework(hw_id: int, req: HomeworkUpdateRequest, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    hw = db.query(Homework).filter(Homework.id == hw_id).first()
    if not hw:
        raise HTTPException(status_code=404, detail="Домашнє завдання не знайдено")
        
    if hw.staff_id != staff.id and staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено. Ви можете редагувати тільки свої записи.")
        
    hw.text = req.text
    
    # Sync with matching Grade.homework fields for students of this group
    students = db.query(Student).filter(Student.group_name == hw.group_name).all()
    student_ids = [s.id for s in students]
    if student_ids:
        db.query(Grade).filter(
            Grade.subject_id == hw.subject_id,
            Grade.date_earned == hw.date,
            Grade.student_id.in_(student_ids)
        ).update({Grade.homework: req.text}, synchronize_session=False)
        
    subject = db.query(Subject).filter(Subject.ID == hw.subject_id).first()
    if subject and student_ids:
        notifs = [
            Notification(
                student_id=sid,
                title="Оновлено домашнє завдання!",
                message=f"Оновлено ДЗ з предмету '{subject.name}' (дата: {hw.date.strftime('%Y-%m-%d')}).",
                type="homework"
            ) for sid in student_ids
        ]
        db.add_all(notifs)

    db.commit()
    return {"status": "success"}


@app.post("/api/teacher/attendance")
def submit_attendance(req: AttendanceSubmitRequest, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
        
    if staff.role == 'teacher':
        student = db.query(Student).filter(Student.id == req.student_id).first()
        if not student:
            raise HTTPException(status_code=404, detail="Студента не знайдено")
        group = db.query(Group).filter(Group.Name == student.group_name).first()
        if not group:
            raise HTTPException(status_code=400, detail="Групу студента не знайдено")
        teaching_record = db.query(TeacherGroupSubject).filter(
            TeacherGroupSubject.TeacherID == staff.id,
            TeacherGroupSubject.GroupID == group.ID,
            TeacherGroupSubject.SubjectID == req.subject_id
        ).first()
        if not teaching_record:
            raise HTTPException(status_code=403, detail="Ви не маєте доступу до виставлення відвідуваності цій групі з цього предмету.")
            
    try:
        date_obj = datetime.strptime(req.date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Невірний формат дати (YYYY-MM-DD)")
        
    existing_att = db.query(Attendance).filter(
        Attendance.student_id == req.student_id,
        Attendance.subject_id == req.subject_id,
        Attendance.date == date_obj
    ).first()
    
    if existing_att:
        existing_att.status = req.status
    else:
        new_att = Attendance(
            student_id=req.student_id,
            subject_id=req.subject_id,
            date=date_obj,
            status=req.status
        )
        db.add(new_att)
        
    if req.status == 'н':
        subject = db.query(Subject).filter(Subject.ID == req.subject_id).first()
        if subject:
            notif = Notification(
                student_id=req.student_id,
                title="Пропуск!",
                message=f"Відмічено пропуск з предмету '{subject.name}' за {req.date}.",
                type="attendance"
            )
            db.add(notif)

    db.commit()
    return {"status": "success", "message": "Відвідуваність збережено!"}


# ----------------- POST-ЕНДПОІНТ ДЛЯ ЗБЕРЕЖЕННЯ ЗАЯВИ ПРО ПРОПУСК -----------------

class AbsenceSubmitRequest(BaseModel):
    """
    Pydantic-схема для валідації тіла POST-запиту на подачу заяви про пропуск.
    """
    absence_date: str   # Дата пропуску у форматі YYYY-MM-DD (стандарт HTML input[type=date])
    reason:       str   # Категорія причини: 'illness' | 'family' | 'other'
    description:  str = ""  # Детальний опис (необов'язково, за замовчуванням порожній рядок)
    file_name:    str = ""  # Ім'я прикріпленого файлу (необов'язково)

@app.post("/api/absence/submit")
def submit_absence_request(
    req: AbsenceSubmitRequest,
    db: Session = Depends(get_db),
    session_user: str = Cookie(None)
):
    """
    Приймає дані форми пояснення пропуску та зберігає їх у tblAbsenceRequests.
    Також синхронізує статус пропуску в таблиці журналів відвідуваності tblAttendance.
    Поточний студент визначається автоматично через сесію (кукі session_user).
    Доступно лише для авторизованих студентів.
    """
    print(f"[ДЕНЬ-ПРОПУСКУ-БЕКЕНД] Отримано запит від студента (сесія: {session_user}): {req}")

    try:
        # Отримуємо студента за сесією або фолбеком
        student = get_active_student(db, session_user)
        print(f"[ДЕНЬ-ПРОПУСКУ-БЕКЕНД] Знайдено студента: ID {student.id}, ПІБ {student.full_name}")

        # Перетворюємо рядок дати у об'єкт Python date
        try:
            absence_dt = datetime.strptime(req.absence_date, "%Y-%m-%d").date()
        except ValueError:
            print(f"[ДЕНЬ-ПРОПУСКУ-БЕКЕНД] Неправильний формат дати: {req.absence_date}")
            raise HTTPException(
                status_code=400,
                detail="Неправильний формат дати. Очікується YYYY-MM-DD."
            )

        # Перевіряємо, що причина є допустимою
        allowed_reasons = {"illness", "family", "other"}
        if req.reason not in allowed_reasons:
            print(f"[ДЕНЬ-ПРОПУСКУ-БЕКЕНД] Недопустима причина пропуску: {req.reason}")
            raise HTTPException(
                status_code=400,
                detail=f"Недопустима причина. Дозволені значення: {', '.join(allowed_reasons)}."
            )

        # Крок А: Створюємо новий запис у базі даних
        new_request = AbsenceRequest(
            student_id   = student.id,           # Прив'язуємо жорстко до поточного студента
            absence_date = absence_dt,
            reason       = req.reason,
            description  = req.description.strip() or None,
            file_name    = req.file_name.strip() or None,
            status       = "На розгляді"         # Статус за замовчуванням
        )

        db.add(new_request)
        db.commit()
        db.refresh(new_request)
        print(f"[ДЕНЬ-ПРОПУСКУ-БЕКЕНД] Збережено запит у tblAbsenceRequests з ID {new_request.id}")

        # Крок Б: Синхронізація з журналом відвідуваності (tblAttendance)
        # Шукаємо запис пропуску студента на цю саму дату
        attendance_record = db.query(Attendance).filter(
            Attendance.student_id == student.id,
            Attendance.date == absence_dt
        ).first()

        if attendance_record:
            print(f"[ДЕНЬ-ПРОПУСКУ-БЕКЕНД] Знайдено запис відвідуваності: ID {attendance_record.id}, поточний статус '{attendance_record.status}'")
            # Якщо статус пропуску звичайний ('н' - без поважної причини)
            if attendance_record.status == "н":
                # Змінюємо на поважну причину ('п')
                attendance_record.status = "п"
                # Заповнюємо додаткові поля інформацією з заяви
                attendance_record.absence_reason = req.reason
                attendance_record.absence_description = req.description.strip() or None
                attendance_record.absence_file_name = req.file_name.strip() or None
                attendance_record.absence_request_id = new_request.id
                
                db.commit()
                print(f"[ДЕНЬ-ПРОПУСКУ-БЕКЕНД] Успішно оновлено статус відвідуваності на 'п' (з поважної причини) для запису ID {attendance_record.id}")
            else:
                print(f"[ДЕНЬ-ПРОПУСКУ-БЕКЕНД] Статус відвідуваності не потребує оновлення (поточний статус: '{attendance_record.status}')")
        else:
            print(f"[ДЕНЬ-ПРОПУСКУ-БЕКЕНД] Записів відвідуваності для студента ID {student.id} на дату {absence_dt} не знайдено в tblAttendance")

        return {
            "status":  "success",
            "message": "Вашу заяву про пропуск успішно прийнято та передано на розгляд.",
            "request_id": new_request.id
        }
    except HTTPException as he:
        # Перенаправляємо помилки HTTPException без змін
        raise he
    except Exception as e:
        db.rollback()
        print(f"[ДЕНЬ-ПРОПУСКУ-БЕКЕНД] Непередбачена помилка під час обробки запиту: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Внутрішня помилка сервера при збереженні заяви: {str(e)}"
        )


# ----------------- ЕНДПОІНТИ МОДЕРАЦІЇ ЗАЯВОК НА ПРОПУСК (для викладача) -----------------

@app.get("/api/teacher/absence-requests")
def get_pending_absence_requests(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Повертає список усіх заявок зі статусом 'На розгляді'.
    Доступно тільки для викладачів, менеджерів та адміністраторів.
    """
    if not session_user:
        raise HTTPException(status_code=401, detail="Неавторизовано")
    staff = get_active_staff(db, session_user)
    if not staff or staff.role not in ["teacher", "manager", "admin"]:
        raise HTTPException(status_code=403, detail="Доступ заборонено")

    # Отримуємо всі заявки зі статусом "На розгляді", разом зі студентом
    from sqlalchemy.orm import joinedload
    query = db.query(AbsenceRequest).options(joinedload(AbsenceRequest.student)).filter(AbsenceRequest.status == "На розгляді")
    
    if staff.role == 'teacher':
        taught_groups = db.query(Group).join(TeacherGroupSubject, Group.ID == TeacherGroupSubject.GroupID).filter(TeacherGroupSubject.TeacherID == staff.id).all()
        group_names = [g.name for g in taught_groups]
        query = query.join(Student).filter(Student.group_name.in_(group_names))

    requests = query.order_by(AbsenceRequest.absence_date.desc()).all()

    result = []
    for r in requests:
        result.append({
            "id":           r.id,
            "student_id":   r.student_id,
            "student_name": r.student.full_name if r.student else "Невідомий студент",
            "group_name":   r.student.group_name if r.student else "—",
            "absence_date": r.absence_date.strftime("%Y-%m-%d"),
            "reason":       r.reason,
            "description":  r.description or "",
            "file_name":    r.file_name or "",
            "status":       r.status,
            "submitted_at": r.submitted_at.strftime("%d.%m.%Y %H:%M"),
        })
    return result


@app.post("/api/teacher/absence-requests/{request_id}/approve")
def approve_absence_request(request_id: int, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Схвалює заявку на пропуск.
    - Оновлює статус AbsenceRequest → 'Схвалено'
    - Створює або оновлює запис у tblAttendance зі статусом 'п' (поважна причина)
    """
    if not session_user:
        raise HTTPException(status_code=401, detail="Неавторизовано")
    staff = get_active_staff(db, session_user)
    if not staff or staff.role not in ["teacher", "manager", "admin"]:
        raise HTTPException(status_code=403, detail="Доступ заборонено")

    # Знаходимо заявку
    req = db.query(AbsenceRequest).filter(AbsenceRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Заявку не знайдено")

    # Оновлюємо статус заявки
    req.status = "Схвалено"

    # Шукаємо усі предмети студента на цю дату (через tblAttendance або пишемо новий запис)
    # Знаходимо будь-який запис відвідуваності студента на цю дату і оновлюємо
    att_records = db.query(Attendance).filter(
        Attendance.student_id == req.student_id,
        Attendance.date == req.absence_date
    ).all()

    if att_records:
        # Оновлюємо всі записи на цю дату → поважна причина
        for att in att_records:
            att.status = "п"
            att.absence_reason      = req.reason
            att.absence_description = req.description
            att.absence_file_name   = req.file_name
            att.absence_request_id  = req.id
    else:
        # Якщо записів немає — шукаємо предмет студента щоб створити запис
        # Знаходимо будь-який предмет по групі студента
        student = db.query(Student).filter(Student.id == req.student_id).first()
        if student:
            subj = db.query(Subject).join(
                Staff, Subject.teacher_id == Staff.id
            ).first()
            if subj:
                new_att = Attendance(
                    student_id=req.student_id,
                    subject_id=subj.id,
                    date=req.absence_date,
                    status="п",
                    absence_reason=req.reason,
                    absence_description=req.description,
                    absence_file_name=req.file_name,
                    absence_request_id=req.id
                )
                db.add(new_att)

    notif = Notification(
        student_id=req.student_id,
        title="Заявку схвалено",
        message=f"Вашу заявку на пропуск від {req.absence_date} схвалено.",
        type="system"
    )
    db.add(notif)

    db.commit()
    return {"status": "success", "message": "Заявку схвалено. Пропуск відмічено як поважний ('п')."}


@app.post("/api/teacher/absence-requests/{request_id}/reject")
def reject_absence_request(request_id: int, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Відхиляє заявку на пропуск.
    - Оновлює статус AbsenceRequest → 'Відхилено'
    - Створює або оновлює запис у tblAttendance зі статусом 'н' (без поважної причини)
    """
    if not session_user:
        raise HTTPException(status_code=401, detail="Неавторизовано")
    staff = get_active_staff(db, session_user)
    if not staff or staff.role not in ["teacher", "manager", "admin"]:
        raise HTTPException(status_code=403, detail="Доступ заборонено")

    req = db.query(AbsenceRequest).filter(AbsenceRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Заявку не знайдено")

    # Оновлюємо статус заявки
    req.status = "Відхилено"

    # Оновлюємо відповідні записи відвідуваності → без поважної причини
    att_records = db.query(Attendance).filter(
        Attendance.student_id == req.student_id,
        Attendance.date == req.absence_date
    ).all()

    if att_records:
        for att in att_records:
            att.status = "н"
            att.absence_reason      = None
            att.absence_description = None
            att.absence_file_name   = None
            att.absence_request_id  = req.id
    else:
        # Якщо записів немає — створюємо новий 'н' запис
        student = db.query(Student).filter(Student.id == req.student_id).first()
        if student:
            first_subj = db.query(Subject).first()
            if first_subj:
                new_att = Attendance(
                    student_id=req.student_id,
                    subject_id=first_subj.id,
                    date=req.absence_date,
                    status="н",
                    absence_request_id=req.id
                )
                db.add(new_att)

    notif = Notification(
        student_id=req.student_id,
        title="Заявку відхилено",
        message=f"Вашу заявку на пропуск від {req.absence_date} відхилено.",
        type="system"
    )
    db.add(notif)

    db.commit()
    return {"status": "success", "message": "Заявку відхилено. Пропуск відмічено як 'н'."}



# ----------------- ЕНДПОІНТИ СПОВІЩЕНЬ -----------------

@app.get("/api/student/notifications")
def get_notifications(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Повертає останні 50 сповіщень для студента.
    """
    student = get_active_student(db, session_user)
    
    notifications = db.query(Notification).filter(Notification.student_id == student.id).order_by(Notification.created_at.desc()).limit(50).all()
    
    return [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "type": n.type,
            "is_read": n.is_read,
            "created_at": n.created_at.strftime("%d.%m.%Y %H:%M")
        } for n in notifications
    ]

@app.post("/api/student/notifications/{notif_id}/read")
def read_notification(notif_id: int, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    student = get_active_student(db, session_user)
    notif = db.query(Notification).filter(Notification.id == notif_id, Notification.student_id == student.id).first()
    if notif:
        notif.is_read = True
        db.commit()
    return {"status": "success"}

@app.post("/api/student/notifications/read-all")
def read_all_notifications(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    student = get_active_student(db, session_user)
    db.query(Notification).filter(Notification.student_id == student.id, Notification.is_read == False).update({"is_read": True})
    db.commit()
    return {"status": "success"}

@app.delete("/api/student/notifications/{notif_id}")
def delete_notification(notif_id: int, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    student = get_active_student(db, session_user)
    notif = db.query(Notification).filter(Notification.id == notif_id, Notification.student_id == student.id).first()
    if notif:
        db.delete(notif)
        db.commit()
    return {"status": "success"}

class NewsSubmitRequest(BaseModel):

    title: str
    content: str

class CommentRequest(BaseModel):
    text: str

class ReactionRequest(BaseModel):
    reaction_type: str

@app.get("/api/news")
def get_news_list(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Повертає список усіх новин коледжу з коментарями та реакціями.
    """
    try:
        student = get_active_student(db, session_user)
    except HTTPException:
        student = None
        # This will raise an exception if they are not staff either
        get_active_staff(db, session_user)
    from sqlalchemy.orm import selectinload, joinedload
    news_items = db.query(News).options(
        selectinload(News.reactions),
        selectinload(News.comments).joinedload(Comment.student),
        joinedload(News.staff),
        joinedload(News.author)
    ).order_by(News.published_date.desc()).all()
    
    result = []
    for n in news_items:
        # Підрахунок реакцій
        reactions = n.reactions
        happy_count = sum(1 for r in reactions if r.reaction_type == 'happy')
        angry_count = sum(1 for r in reactions if r.reaction_type == 'angry')
        sad_count = sum(1 for r in reactions if r.reaction_type == 'sad')
        
        # Реакція поточного студента
        current_user_reaction = next((r.reaction_type for r in reactions if student and r.student_id == student.id), None)
        
        # Коментарі
        comments_list = [
            {
                "ID": c.id,
                "Text": c.text,
                "CreatedAt": c.created_at.strftime("%d.%m.%Y %H:%M"),
                "StudentName": f"{c.student.full_name} ({c.student.group_name})"
            } for c in sorted(n.comments, key=lambda x: x.created_at)
        ]
        
        result.append({
            "ID": n.id,
            "Title": n.title,
            "Content": n.content,
            "PublishedDate": n.published_date.strftime("%d.%m.%Y %H:%M"),
            "Author": n.staff.full_name if n.staff else (n.author.full_name if n.author else "Невідомий автор"),
            "Reactions": {
                "Happy": happy_count,
                "Angry": angry_count,
                "Sad": sad_count,
                "CurrentUserReaction": current_user_reaction
            },
            "Comments": comments_list
        })
    return result

@app.post("/api/news")
def create_news(req: NewsSubmitRequest, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено. Тільки для менеджерів та адміністраторів.")
    new_news = News(
        title=req.title,
        content=req.content,
        published_date=datetime.utcnow(),
        author_id=staff.id,
        staff_id=staff.id
    )
    db.add(new_news)
    db.commit()
    
    # Сповістити всіх студентів
    all_students = db.query(Student).all()
    notifs = []
    for s in all_students:
        notifs.append(Notification(
            student_id=s.id,
            title=f"Нова новина: {req.title}",
            message=f"ID:{new_news.id}",
            type="news"
        ))
    if notifs:
        db.add_all(notifs)
        db.commit()
        
    return {"Status": "success", "ID": new_news.id}

@app.put("/api/news/{news_id}")
def update_news(news_id: int, req: NewsSubmitRequest, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено. Тільки для менеджерів та адміністраторів.")
    news_item = db.query(News).filter(News.id == news_id).first()
    if not news_item:
        raise HTTPException(status_code=404, detail="Новину не знайдено")
        
    news_item.title = req.title
    news_item.content = req.content
    db.commit()
    
    # Сповістити всіх студентів про оновлення
    all_students = db.query(Student).all()
    notifs = []
    for s in all_students:
        notifs.append(Notification(
            student_id=s.id,
            title=f"Оновлено новину: {req.title}",
            message=f"ID:{news_item.id}",
            type="news"
        ))
    if notifs:
        db.add_all(notifs)
        db.commit()
        
    return {"Status": "success"}

@app.delete("/api/news/{news_id}")
def delete_news(news_id: int, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено. Тільки для менеджерів та адміністраторів.")
    news_item = db.query(News).filter(News.id == news_id).first()
    if not news_item:
        raise HTTPException(status_code=404, detail="Новину не знайдено")
        
    db.delete(news_item)
    db.commit()
    return {"Status": "success"}

@app.delete("/api/news/comments/{comment_id}")
def delete_news_comment(comment_id: int, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено. Тільки для менеджерів та адміністраторів.")
    
    comment_item = db.query(Comment).filter(Comment.id == comment_id).first()
    if not comment_item:
        raise HTTPException(status_code=404, detail="Коментар не знайдено")
        
    db.delete(comment_item)
    db.commit()
    return {"Status": "success"}

@app.post("/api/news/{news_id}/comment")
def post_comment(news_id: int, req: CommentRequest, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Додає коментар до новини від поточного студента.
    """
    student = get_active_student(db, session_user)
    news_item = db.query(News).filter(News.id == news_id).first()
    if not news_item:
        raise HTTPException(status_code=404, detail="Новину не знайдено")
        
    new_comment = Comment(
        news_id=news_id,
        student_id=student.id,
        text=req.text
    )
    db.add(new_comment)
    db.commit()
    return {"status": "success", "message": "Коментар додано"}

@app.post("/api/news/{news_id}/react")
def post_reaction(news_id: int, req: ReactionRequest, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Додає, оновлює або видаляє реакцію студента на новину.
    """
    student = get_active_student(db, session_user)
    news_item = db.query(News).filter(News.id == news_id).first()
    if not news_item:
        raise HTTPException(status_code=404, detail="Новину не знайдено")
        
    if req.reaction_type not in ['happy', 'angry', 'sad']:
        raise HTTPException(status_code=400, detail="Неправильний тип реакції")
        
    existing_reaction = db.query(Reaction).filter(
        Reaction.news_id == news_id,
        Reaction.student_id == student.id
    ).first()
    
    if existing_reaction:
        if existing_reaction.reaction_type == req.reaction_type:
            # Видаляємо реакцію, якщо клікнули на ту саму
            db.delete(existing_reaction)
            message = "Реакцію видалено"
        else:
            # Змінюємо тип реакції
            existing_reaction.reaction_type = req.reaction_type
            message = "Реакцію змінено"
    else:
        # Додаємо нову реакцію
        new_reaction = Reaction(
            news_id=news_id,
            student_id=student.id,
            reaction_type=req.reaction_type
        )
        db.add(new_reaction)
        message = "Реакцію додано"
        
    db.commit()
    return {"status": "success", "message": message}


@app.get("/api/schedule/current")
def get_current_schedule(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Повертає розклад занять для поточного авторизованого студента (за його групою).
    Використовує Eager Loading (joinedload) для уникнення N+1 запитів.
    """
    from sqlalchemy.orm import joinedload
    student = get_active_student(db, session_user)
    
    # Знаходимо групу за її назвою (group_name в моделі Student)
    group = db.query(Group).filter(Group.Name == student.group_name).first()
    if not group:
        return []
        
    # Запит із жадібним завантаженням зв'язків
    lessons = db.query(Schedule).options(
        joinedload(Schedule.subject),
        joinedload(Schedule.teacher)
    ).filter(
        Schedule.GroupID == group.ID
    ).order_by(
        Schedule.DayOfWeek,
        Schedule.LessonNumber
    ).all()
    
    # Повертаємо у PascalCase форматі відповідно до вимог
    result = []
    for lesson in lessons:
        result.append({
            "ID": lesson.ID,
            "GroupID": lesson.GroupID,
            "SubjectID": lesson.SubjectID,
            "TeacherID": lesson.TeacherID,
            "DayOfWeek": lesson.DayOfWeek,
            "LessonNumber": lesson.LessonNumber,
            "Room": lesson.Room,
            "SubjectName": lesson.subject.Name if lesson.subject else "Невідомий предмет",
            "TeacherName": lesson.teacher.PIB if lesson.teacher else "Невідомий викладач"
        })
        
    return result


@app.get("/api/calendar/current")
def get_calendar_lessons(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    """
    Повертає розклад занять студента на навчальний тиждень у старому форматі для сумісності.
    """
    schedule_data = get_current_schedule(db, session_user)
    
    result = []
    for item in schedule_data:
        result.append({
            "day_of_week": item["DayOfWeek"],
            "pair": item["LessonNumber"],
            "subject": item["SubjectName"],
            "teacher": item["TeacherName"],
            "room": item["Room"]
        })
    return result

# --- SCHEDULE BUILDER ENDPOINTS (ADMIN/MANAGER) ---

@app.get("/api/admin/groups")
def get_admin_groups(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
    groups = db.query(Group).all()
    return [{"id": g.ID, "name": g.Name} for g in groups]

@app.get("/api/admin/teachers")
def get_admin_teachers(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
    teachers = db.query(Teacher).all()
    return [{"id": t.ID, "full_name": t.PIB} for t in teachers]

@app.get("/api/admin/schedule/{group_id}")
def get_admin_schedule(group_id: int, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
    schedule = db.query(Schedule).filter(Schedule.group_id == group_id).all()
    return [{
        "day_of_week": s.day_of_week,
        "lesson_number": s.lesson_number,
        "subject_id": s.subject_id,
        "teacher_id": s.teacher_id,
        "room": s.room
    } for s in schedule]

class ScheduleSlot(BaseModel):
    day_of_week: int
    lesson_number: int
    subject_id: int
    teacher_id: int
    room: str = ""

@app.post("/api/admin/schedule/{group_id}")
def save_admin_schedule(group_id: int, slots: List[ScheduleSlot], db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
        
    group = db.query(Group).filter(Group.ID == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Групу не знайдено")
        
    # Видаляємо старий розклад
    db.query(Schedule).filter(Schedule.group_id == group_id).delete()
    
    # Додаємо новий
    for slot in slots:
        new_slot = Schedule(
            group_id=group_id,
            subject_id=slot.subject_id,
            teacher_id=slot.teacher_id,
            day_of_week=slot.day_of_week,
            lesson_number=slot.lesson_number,
            room=slot.room
        )
        db.add(new_slot)
        
    # Сповіщаємо всіх студентів групи
    students = db.query(Student).filter(Student.group_name == group.Name).all()
    notifs = []
    for s in students:
        notifs.append(Notification(
            student_id=s.id,
            title="Розклад оновлено!",
            message=f"Розклад занять для групи '{group.Name}' було оновлено. Перевірте актуальний графік!",
            type="schedule"
        ))
    db.add_all(notifs)
        
    db.commit()
    return {"status": "success"}

# --- USER MANAGEMENT (ACCOUNTS) ENDPOINTS ---

class StudentCreateUpdate(BaseModel):
    login: str
    password: str = None
    full_name: str
    specialization: str
    course: int
    group_name: str
    admission_year: int
    journal_number: int

class StaffCreateUpdate(BaseModel):
    login: str
    password: str = None
    full_name: str
    role: str

@app.get("/api/admin/students")
def get_all_students(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
    students = db.query(Student).all()
    return [{
        "Id": s.id,
        "Login": s.login,
        "FullName": s.full_name,
        "GroupName": s.group_name,
        "Specialization": s.specialization,
        "Course": s.course,
        "AdmissionYear": s.admission_year,
        "JournalNumber": s.journal_number
    } for s in students]

@app.post("/api/admin/students")
def create_student(req: StudentCreateUpdate, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
    if not req.password:
        raise HTTPException(status_code=400, detail="Пароль обов'язковий при створенні")
        
    hashed = pwd_context.hash(req.password)
    new_student = Student(
        login=req.login,
        password_hash=hashed,
        full_name=req.full_name,
        specialization=req.specialization,
        course=req.course,
        group_name=req.group_name,
        admission_year=req.admission_year,
        journal_number=req.journal_number
    )
    db.add(new_student)
    db.commit()
    return {"Status": "Success"}

@app.put("/api/admin/students/{student_id}")
def update_student(student_id: int, req: StudentCreateUpdate, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
    
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Студента не знайдено")
        
    student.login = req.login
    student.full_name = req.full_name
    student.specialization = req.specialization
    student.course = req.course
    student.group_name = req.group_name
    student.admission_year = req.admission_year
    student.journal_number = req.journal_number
    if req.password:
        student.password_hash = pwd_context.hash(req.password)
        
    db.commit()
    return {"Status": "Success"}

@app.delete("/api/admin/students/{student_id}")
def delete_student(student_id: int, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ['admin', 'manager']:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
    
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Студента не знайдено")
        
    db.delete(student)
    db.commit()
    return {"Status": "Success"}

@app.get("/api/admin/staff")
def get_all_staff(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role != 'admin':
        raise HTTPException(status_code=403, detail="Доступ заборонено. Тільки адміністратор.")
    all_staff = db.query(Staff).all()
    return [{
        "Id": s.id,
        "Login": s.login,
        "FullName": s.full_name,
        "Role": s.role
    } for s in all_staff]

@app.post("/api/admin/staff")
def create_staff(req: StaffCreateUpdate, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role != 'admin':
        raise HTTPException(status_code=403, detail="Доступ заборонено")
    if not req.password:
        raise HTTPException(status_code=400, detail="Пароль обов'язковий при створенні")
        
    hashed = pwd_context.hash(req.password)
    new_staff = Staff(
        login=req.login,
        password_hash=hashed,
        full_name=req.full_name,
        role=req.role
    )
    db.add(new_staff)
    db.commit()
    
    if req.role == 'teacher':
        new_teacher = Teacher(id=new_staff.id, full_name=new_staff.full_name)
        db.add(new_teacher)
        db.commit()
        
    return {"Status": "Success"}

@app.put("/api/admin/staff/{staff_id}")
def update_staff(staff_id: int, req: StaffCreateUpdate, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    curr_staff = get_active_staff(db, session_user)
    if curr_staff.role != 'admin':
        raise HTTPException(status_code=403, detail="Доступ заборонено")
        
    target_staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not target_staff:
        raise HTTPException(status_code=404, detail="Персонал не знайдено")
        
    target_staff.login = req.login
    target_staff.full_name = req.full_name
    
    old_role = target_staff.role
    target_staff.role = req.role
    
    if req.password:
        target_staff.password_hash = pwd_context.hash(req.password)
        
    db.commit()
    
    if old_role != 'teacher' and req.role == 'teacher':
        teacher = db.query(Teacher).filter(Teacher.ID == staff_id).first()
        if not teacher:
            db.add(Teacher(id=target_staff.id, full_name=target_staff.full_name))
            db.commit()
    elif old_role == 'teacher' and req.role != 'teacher':
        teacher = db.query(Teacher).filter(Teacher.ID == staff_id).first()
        if teacher:
            db.delete(teacher)
            db.commit()
            
    return {"Status": "Success"}

@app.delete("/api/admin/staff/{staff_id}")
def delete_staff(staff_id: int, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    curr_staff = get_active_staff(db, session_user)
    if curr_staff.role != 'admin':
        raise HTTPException(status_code=403, detail="Доступ заборонено")
        
    target_staff = db.query(Staff).filter(Staff.id == staff_id).first()
    if not target_staff:
        raise HTTPException(status_code=404, detail="Персонал не знайдено")
        
    teacher = db.query(Teacher).filter(Teacher.ID == staff_id).first()
    if teacher:
        db.delete(teacher)
        
    db.delete(target_staff)
    db.commit()
    return {"Status": "Success"}

# ----------------- GLOBAL SETTINGS & ADMIN TOOLS -----------------

class SettingsUpdate(BaseModel):
    current_semester: Optional[str] = None
    block_old_grades: Optional[bool] = None
    maintenance_mode: Optional[bool] = None

@app.get("/api/settings")
def get_global_settings():
    return settings.load_settings()

@app.post("/api/settings")
def update_global_settings(req: SettingsUpdate, db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role != "admin":
        raise HTTPException(status_code=403, detail="Доступ заборонено. Тільки для адміністраторів.")
    
    current_settings = settings.load_settings()
    if req.current_semester is not None:
        current_settings["current_semester"] = req.current_semester
    if req.block_old_grades is not None:
        current_settings["block_old_grades"] = req.block_old_grades
    if req.maintenance_mode is not None:
        current_settings["maintenance_mode"] = req.maintenance_mode
        
    if settings.save_settings(current_settings):
        return {"status": "success", "settings": current_settings}
    else:
        raise HTTPException(status_code=500, detail="Помилка при збереженні налаштувань")

@app.get("/api/admin/backup")
def create_database_backup(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role != "admin":
        raise HTTPException(status_code=403, detail="Доступ заборонено")
        
    db_path = os.path.join(os.path.dirname(__file__), "diploma.db")
    if not os.path.exists(db_path):
        raise HTTPException(status_code=404, detail="База даних не знайдена")
        
    return FileResponse(path=db_path, filename="diploma_backup.db", media_type="application/octet-stream")

@app.get("/api/admin/export/grades")
def export_grades_csv(db: Session = Depends(get_db), session_user: str = Cookie(None)):
    staff = get_active_staff(db, session_user)
    if staff.role not in ["admin", "manager"]:
        raise HTTPException(status_code=403, detail="Доступ заборонено")
        
    # Створюємо Excel книгу
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Оцінки"
    
    # Заголовки
    headers = ["ID", "Група", "Студент (ПІБ)", "Предмет", "Оцінка", "Дата", "Домашнє завдання"]
    ws.append(headers)
    
    # Робимо заголовки жирними
    for col in range(1, 8):
        ws.cell(row=1, column=col).font = openpyxl.styles.Font(bold=True)
    
    # Дані
    from sqlalchemy.orm import joinedload
    grades = db.query(Grade).options(joinedload(Grade.student), joinedload(Grade.subject)).all()
    
    for g in grades:
        group = g.student.group_name if g.student else "Невідомо"
        student_name = g.student.full_name if g.student else f"ID {g.student_id}"
        subject_name = g.subject.name if g.subject else f"ID {g.subject_id}"
        ws.append([g.id, group, student_name, subject_name, g.grade, str(g.date_earned) if g.date_earned else "", g.homework or ""])
        
    # Автоматична ширина колонок
    column_widths = {'A': 5, 'B': 12, 'C': 35, 'D': 35, 'E': 10, 'F': 15, 'G': 50}
    for col, width in column_widths.items():
        ws.column_dimensions[col].width = width
        
    # Зберігаємо у пам'ять
    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    
    return StreamingResponse(
        iter([output.getvalue()]), 
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 
        headers={"Content-Disposition": "attachment; filename=grades_export.xlsx"}
    )
