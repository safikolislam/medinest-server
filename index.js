const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
dotenv.config();
const { MongoClient, ServerApiVersion,ObjectId } = require('mongodb');
const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());



const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.mofktee.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;


const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {

    await client.connect();

   const database = client.db("medinest"); 
    const medicinesCollection = database.collection("medicines");

   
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

    app.delete('/medicines/:id', async (req, res) => {
      const id = req.params.id;
      try {
        const result = await medicinesCollection.deleteOne({ _id: new ObjectId(id) });
        if (result.deletedCount === 1) {
          res.status(200).json({ message: "Deleted successfully" });
        } else {
          res.status(404).json({ message: "Medicine not found" });
        }
      } catch (error) {
        res.status(500).json({ message: "Delete failed" });
      }
    });
 
    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
  
    // await client.close();
  }
}
run().catch(console.dir);











app.get('/',(req,res)=>{
    res.send('medinest server is running')
})
app.listen(port,()=>{
    console.log(`Server is listening on port ${port}`);
})


