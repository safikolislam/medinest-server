# 🏥 Multi-Vendor Medicine E-commerce - Server

This is the **backend (server side)** of the Multi-Vendor Medicine Selling E-commerce Website built with the **MERN stack**.  
The server provides APIs for authentication, medicines, categories, orders, payments, reports, and role-based dashboards (Admin, Seller, User).

---





## ⚡ Features
- User authentication & authorization with **JWT** and **Firebase verification**  
- Role-based access control: `User`, `Seller`, `Admin`  
- CRUD APIs for medicines, categories, and advertisements  
- Secure payment integration with **Stripe**  
- Order & payment management (pending/paid status)  
- Sales report export in **CSV / XLSX / PDF**  
- Middleware protection for private routes  
- Uses **environment variables** to hide sensitive credentials  
- Follows RESTful API design  

---

## 🛠️ Tech Stack
- **Runtime**: Node.js  
- **Framework**: Express.js  
- **Database**: MongoDB with Mongoose ODM  
- **Authentication**: Firebase Admin SDK + JWT  
- **Payments**: Stripe API  
- **Utilities**: cors, dotenv, bcrypt, multer, pdfkit  

---

## 📂 Project Structure
server/
├─ controllers/ # Route controllers (business logic)
├─ models/ # Mongoose schemas
├─ routes/ # API route definitions
├─ middleware/ # Auth & role-based middlewares
├─ utils/ # Helpers (pdf, csv, etc.)
├─ index.js # Entry point
└─ README.md

yaml
Copy code

---

## ⚙️ Environment Variables
Create a `.env` file inside the `server/` directory:

```env
PORT=5000
MONGO_URI=your_mongodb_atlas_url
JWT_SECRET=your_jwt_secret
STRIPE_SECRET_KEY=your_stripe_secret_key

FIREBASE_PROJECT_ID=your_project_id
FIREBASE_CLIENT_EMAIL=your_client_email
FIREBASE_PRIVATE_KEY="your_private_key"
🚀 Getting Started
1. Clone the repository
bash
Copy code
git clone https://github.com/your-username/your-repo.git
cd server
2. Install dependencies
bash
Copy code
npm install
3. Run the server (development mode)
bash
Copy code
npm run dev
4. Build for production
bash
Copy code
npm start
📌 API Endpoints
Auth
POST /api/auth/token – Verify Firebase token and issue server JWT

Categories
GET /api/categories – List all categories

POST /api/categories – Add a category (admin)

Products
GET /api/products – Get products (pagination, search, sort)

POST /api/products – Add product (seller)

PUT /api/products/:id – Update product (seller/admin)

DELETE /api/products/:id – Delete product

Orders & Payments
POST /api/orders – Create new order

POST /api/payments/create-payment-intent – Stripe payment intent

PUT /api/orders/:id/mark-paid – Mark order paid

Reports
GET /api/reports/sales – Filter sales by date, export to PDF/CSV/XLSX