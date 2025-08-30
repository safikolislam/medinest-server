const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');


dotenv.config();
const app = express();
const port = process.env.PORT || 3000;


app.use(express.json())

  app.use(cors({
    origin: 'http://localhost:5173', 
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  }));



const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.mofktee.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    await client.connect();

    const database = client.db("medinest");
    const medicinesCollection = database.collection("medicines");
    const usersCollection = database.collection("users");

   


 
    app.get('/medicines', async (req, res) => {
      const medicines = await medicinesCollection.find().toArray();
      res.json(medicines);
    });

    app.post('/medicines', async (req, res) => {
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
      const userData = req.body;
      userData.role = 'seller';
      userData.created_at = new Date().toISOString();
      userData.last_loggedIn = new Date().toISOString();

      const query = { email: userData?.email };
      const alreadyExists = await usersCollection.findOne(query);

      if (alreadyExists) {
        const result = await usersCollection.updateOne(query, {
          $set: { last_loggedIn: new Date().toISOString() },
        });
        return res.send(result);
      }

      const result = await usersCollection.insertOne(userData);
      res.send(result);
    });

    app.get('/user/role/:email', async (req, res) => {
      const email = req.params.email;
      const result = await usersCollection.findOne({ email });
      if (!result) return res.status(404).send({ message: 'User Not Found' });
      res.send({ role: result?.role });
    });
  
    app.patch('/quantity-update/:id',async(req,res)=>{
      const id = req.params.id
      const {quantityToUpdate,status} = req.body
      const filter ={_id:new ObjectId(id)}
      const updateDoc={
        $inc:{
          quantity:
          status === 'increase' ? quantityToUpdate : -quantityToUpdate,
        }
      }
         const result = await plantsCollection.updateOne(filter, updateDoc)
      console.log(result)
      res.send(result)
    })



   
    await client.db("admin").command({ ping: 1 });
    console.log(" Connected to MongoDB!");
  } catch (error) {
    console.error(" DB connection failed:", error);
  }
}
run().catch(console.dir);


app.get('/', (req, res) => {
  res.send('medinest server is running');
});


app.listen(port, () => {
  console.log(` Server is listening on port ${port}`);
});





