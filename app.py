import os
import json
import re
import random
import smtplib
from email.mime.text import MIMEText
from flask import Flask, render_template, request, redirect, url_for, flash, jsonify, session

app = Flask(__name__)
app.secret_key = 'super_secret_key'

DB_FILE = 'database.txt'

# Ensure database file exists
if not os.path.exists(DB_FILE):
    with open(DB_FILE, 'w') as f:
        pass

# --- EMAIL CONFIGURATION (YOU MUST FILL THIS) ---
def send_real_email(to_email, otp):
    sender_email = "insightsq.proto@gmail.com"  # <--- REPLACE THIS
    sender_password = "bnll snlx ldxa rdjs"  # <--- REPLACE THIS (16-digit App Password)

    if sender_email == "YOUR_EMAIL@gmail.com":
        print(f" [SIMULATION] System not configured. OTP for {to_email} is: {otp}")
        return True # Return True to allow testing without crashing

    subject = "Your Insight Sq. Verification Code"
    body = f"Hello,\n\nYour One-Time Password (OTP) for password reset is:\n\n{otp}\n\nThis code is valid for this session only.\n\nRegards,\nInsight Sq. Team"

    msg = MIMEText(body)
    msg['Subject'] = subject
    msg['From'] = sender_email
    msg['To'] = to_email

    try:
        # Connect to Gmail's Secure SMTP Server
        with smtplib.SMTP_SSL('smtp.gmail.com', 465) as server:
            server.login(sender_email, sender_password)
            server.sendmail(sender_email, to_email, msg.as_string())
        return True
    except Exception as e:
        print(f"Error sending email: {e}")
        return False

# --- HELPER FUNCTIONS ---

def is_valid_email(email):
    pattern = r'^[\w\.-]+@[\w\.-]+\.\w+$'
    return re.match(pattern, email) is not None

def get_user_data(email):
    """Retrieves user details based on email."""
    with open(DB_FILE, 'r') as f:
        lines = f.readlines()
    
    for line in lines:
        if not line.strip(): continue
        parts = line.strip().split(',', 3)
        
        if len(parts) >= 2:
            stored_email = parts[0]
            if stored_email == email:
                stored_pass = parts[1]
                name = parts[2] if len(parts) > 2 else "Student"
                
                history_str = parts[3] if len(parts) > 3 else "[]"
                try:
                    history = json.loads(history_str)
                except json.JSONDecodeError:
                    history = []

                return {
                    'username': stored_email,
                    'password': stored_pass,
                    'name': name,
                    'exam_history': history
                }
    return None

def validate_login(email, password):
    user = get_user_data(email)
    if user and user['password'] == password:
        return True
    return False

def update_password_in_db(email, new_password):
    lines = []
    with open(DB_FILE, 'r') as f:
        lines = f.readlines()
    
    updated_lines = []
    found = False
    
    for line in lines:
        if not line.strip(): continue
        parts = line.strip().split(',', 3)
        stored_email = parts[0]
        
        if stored_email == email:
            parts[1] = new_password
            updated_lines.append(",".join(parts))
            found = True
        else:
            updated_lines.append(line)
    
    if found:
        with open(DB_FILE, 'w') as f:
            f.writelines(updated_lines)
        return True
    return False

def save_exam_data_to_db(email, new_exam_data):
    lines = []
    with open(DB_FILE, 'r') as f:
        lines = f.readlines()
    
    updated_lines = []
    found = False
    
    for line in lines:
        if not line.strip(): continue
        parts = line.strip().split(',', 3)
        stored_email = parts[0]
        
        if stored_email == email:
            stored_pass = parts[1]
            stored_name = parts[2] if len(parts) > 2 else "Student"
            history_str = parts[3] if len(parts) > 3 else "[]"
            try: current_history = json.loads(history_str)
            except: current_history = []
            
            current_history.append(new_exam_data)
            
            new_line = f"{stored_email},{stored_pass},{stored_name},{json.dumps(current_history)}\n"
            updated_lines.append(new_line)
            found = True
        else:
            updated_lines.append(line)
    
    if found:
        with open(DB_FILE, 'w') as f:
            f.writelines(updated_lines)
        return True
    return False

# --- ROUTES ---

@app.route('/')
def home():
    return redirect(url_for('login_page'))

@app.route('/login', methods=['GET', 'POST'])
def login_page():
    if request.method == 'POST':
        email = request.form.get('email')
        password = request.form.get('password')

        if validate_login(email, password):
            user_data = get_user_data(email)
            return render_template('index.html', student=user_data)
        else:
            flash('Invalid Email or Password', 'error')
            return redirect(url_for('login_page'))

    return render_template('login.html', mode='login')

@app.route('/register', methods=['GET', 'POST'])
def register_page():
    if request.method == 'POST':
        name = request.form.get('name')
        email = request.form.get('email')
        password = request.form.get('password')
        confirm_password = request.form.get('confirm_password')

        if get_user_data(email):
            flash('Email already registered.', 'error')
            return redirect(url_for('login_page'))
        
        if password != confirm_password:
            flash('Passwords do not match', 'error')
            return redirect(url_for('register_page'))

        with open(DB_FILE, 'a') as f:
            f.write(f"{email},{password},{name},[]\n")
        
        flash('Account created successfully! Please login.', 'success')
        return redirect(url_for('login_page'))
            
    return render_template('login.html', mode='register')

# --- FORGOT PASSWORD FLOW ---

@app.route('/forgot_password', methods=['GET', 'POST'])
def forgot_password():
    if request.method == 'POST':
        email = request.form.get('email')
        user = get_user_data(email)
        
        if user:
            # Generate OTP
            otp = str(random.randint(1000, 9999))
            
            # Send Email
            if send_real_email(email, otp):
                session['reset_otp'] = otp
                session['reset_email'] = email
                flash(f"An OTP has been sent to {email}. Please check your inbox.", 'success')
                return render_template('login.html', mode='verify_otp', email=email)
            else:
                flash('Error sending email. Please try again later.', 'error')
                return redirect(url_for('forgot_password'))
        else:
            flash('Email not found.', 'error')
            return redirect(url_for('forgot_password'))
            
    return render_template('login.html', mode='forgot')

@app.route('/verify_otp', methods=['POST'])
def verify_otp():
    entered_otp = request.form.get('otp')
    stored_otp = session.get('reset_otp')
    email = session.get('reset_email')

    if entered_otp and stored_otp and entered_otp == stored_otp:
        session['otp_verified'] = True
        return render_template('login.html', mode='reset', email=email)
    else:
        flash('Invalid OTP. Please try again.', 'error')
        return render_template('login.html', mode='verify_otp', email=email)

@app.route('/reset_password', methods=['POST'])
def reset_password():
    if not session.get('otp_verified'):
        flash('Unauthorized access.', 'error')
        return redirect(url_for('login_page'))

    password = request.form.get('password')
    confirm_password = request.form.get('confirm_password')
    email = session.get('reset_email')

    if password != confirm_password:
        flash('Passwords do not match.', 'error')
        return render_template('login.html', mode='reset', email=email)

    if update_password_in_db(email, password):
        # Clear session
        session.pop('reset_otp', None)
        session.pop('reset_email', None)
        session.pop('otp_verified', None)
        
        flash('Password reset successfully! Please login.', 'success')
        return redirect(url_for('login_page'))
    else:
        flash('Error updating password.', 'error')
        return redirect(url_for('login_page'))

# --- API ---

@app.route('/save_exam', methods=['POST'])
def save_exam():
    data = request.get_json()
    email = data.get('username')
    exam_obj = data.get('examData')
    if save_exam_data_to_db(email, exam_obj):
        return jsonify({'status': 'success'})
    return jsonify({'status': 'error'}), 500

@app.route('/api/history/<email>')
def get_history(email):
    user_data = get_user_data(email)
    return jsonify(user_data['exam_history'] if user_data else [])

if __name__ == '__main__':
    app.run(debug=True)