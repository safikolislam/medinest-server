
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const jwt = require('jsonwebtoken');
const { MongoClient, ServerApiVersion } = require('mongodb');

dotenv.config();
const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:5174'],
  methods: ['GET', 'POST', 'PUT','PATCH' ,'DELETE'],
  credentials: true,
  optionsSuccessStatus: 200
}));


const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.mofktee.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

let medicinesCollection;
let usersCollection;

async function run() {
  try {
    await client.connect();
    const database = client.db("medinest");
    medicinesCollection = database.collection("medicines");
    usersCollection = database.collection("users");

    await client.db("admin").command({ ping: 1 });
    console.log("Connected to MongoDB!");
  } catch (error) {
    console.error("DB connection failed:", error);
  }
}
run().catch(console.dir);


const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).send({ message: 'Unauthorized access' });

  jwt.verify(token, process.env.JWT_SECRET_KEY, (err, decoded) => {
    if (err) {
      console.error("JWT Verify Error:", err);
      return res.status(401).send({ message: 'Unauthorized access' });
    }
    req.user = decoded;
    next();
  });
};



const verifySeller = async (req, res, next) => {
  const email = req?.user?.email;
  const user = await usersCollection.findOne({ email });
  if (!user || user.role !== 'seller') {
    return res.status(403).send({ message: 'Seller only action!', role: user?.role });
  }
  next();
};




app.post('/jwt', (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).send({ message: "Email is required" });

    const token = jwt.sign({ email }, process.env.JWT_SECRET_KEY, { expiresIn: '365d' });
    res.send({ success: true, token });
  } catch (err) {
    console.error("JWT Error:", err);
    res.status(500).send({ message: "Internal Server Error", error: err.message });
  }
});


app.get('/logout', (req, res) => {
  res.send({ success: true });
});


app.get('/medicines', async (req, res) => {
  const medicines = await medicinesCollection.find().toArray();
  res.json(medicines);
});


app.post('/medicines', verifyToken, verifySeller, async (req, res) => {
  const newMedicine = req.body;
  if (!newMedicine.name || !newMedicine.image) {
    return res.status(400).json({ message: "Name and image are required" });
  }

  try {
    const result = await medicinesCollection.insertOne(newMedicine);
    res.status(201).json({ insertedId: result.insertedId });
  } catch (error) {
    console.error("Error inserting medicine:", error);
    res.status(500).json({ message: "Failed to save medicine" });
  }
});


    app.post('/user', async (req, res) => {
      const userData = req.body
      userData.role = 'user'
      userData.created_at = new Date().toISOString()
      userData.last_loggedIn = new Date().toISOString()
      const query = {
        email: userData?.email,
      }
      const alreadyExists = await usersCollection.findOne(query)
      console.log('User already exists: ', !!alreadyExists)
      if (!!alreadyExists) {
        console.log('Updating user data......')
        const result = await usersCollection.updateOne(query, {
          $set: { last_loggedIn: new Date().toISOString() },
        })
        return res.send(result)
      }

      console.log('Creating user data......')
      // return console.log(userData)
      const result = await usersCollection.insertOne(userData)
      res.send(result)
    })


app.get('/user/role/:email',verifyToken,async (req, res) => {
  const email = req.params.email;
  const user = await usersCollection.findOne({ email });
  if (!user) return res.status(404).send({ message: 'User Not Found' });

  res.send({ role: user.role });
});


app.get('/all-users', verifyToken, async (req, res) => {
  const filter = { email: { $ne: req.user.email } };
  const users = await usersCollection.find(filter).toArray();
  res.send(users);
});


          app.patch(
         '/user/role/update/:email',
         verifyToken,
         async (req, res) => {
           const email = req.params.email.trim().toLowerCase()
           const { role } = req.body
           console.log(role)
  
           const filter = { email: email }
            const updateDoc = {
               $set: {
               role,
                  status: 'verified',
               },
              }
            const result = await usersCollection.updateOne(filter, updateDoc)
              console.log(result)
              res.send(result)
           }
           )





 

app.get('/', (req, res) => {
  res.send('medinest server is running');
});


app.listen(port, () => {
  console.log(`Server is listening on port ${port}`);
});





