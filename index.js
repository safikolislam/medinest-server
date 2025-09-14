const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const jwt = require('jsonwebtoken');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');


dotenv.config();

const app = express();
const port = process.env.PORT || 3000;


app.use(
  cors({
    origin: ['http://localhost:5173', 'http://localhost:5174'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
    optionsSuccessStatus: 200,
  })
);

app.use(express.json());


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
let categoriesCollection;
async function run() {
  try {
    await client.connect();
    const database = client.db('medinest');
    medicinesCollection = database.collection('medicines');
    usersCollection = database.collection('users');
   categoriesCollection = database.collection('categories');
    await client.db('admin').command({ ping: 1 });
    console.log('Connected to MongoDB!');
  } catch (error) {
    console.error('DB connection failed:', error);
    process.exit(1); 
  }
}
run().catch(console.dir);




const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).send({ message: 'Unauthorized access' });

  jwt.verify(token, process.env.JWT_SECRET_KEY, (err, decoded) => {
    if (err) return res.status(401).send({ message: 'Unauthorized access' });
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

const verifyAdmin = async (req, res, next) => {
  const email = req.user?.email;
  const user = await usersCollection.findOne({ email });
  if (!user || user.role !== 'admin') {
    return res.status(403).send({ message: 'Admin only action!' });
  }
  next();
};




app.post('/jwt', (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).send({ message: 'Email is required' });

  const token = jwt.sign({ email }, process.env.JWT_SECRET_KEY, { expiresIn: '365d' });
  res.send({ success: true, token });
});


app.post('/user', async (req, res) => {
  try {
    const userData = req.body;
    userData.role = 'user';
    userData.cart = [];
    userData.created_at = new Date().toISOString();
    userData.last_loggedIn = new Date().toISOString();

    const query = { email: userData.email.toLowerCase() };
    const alreadyExists = await usersCollection.findOne(query);

    if (alreadyExists) {
      await usersCollection.updateOne(query, { $set: { last_loggedIn: new Date().toISOString() } });
      return res.send({ message: 'User updated' });
    }

    await usersCollection.insertOne(userData);
    res.send({ message: 'User created' });
  } catch (error) {
    console.error('Error creating/updating user:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});


app.get('/user/role/:email', verifyToken, async (req, res) => {
  const email = req.params.email.toLowerCase();
  const user = await usersCollection.findOne({ email });
  if (!user) return res.status(404).send({ message: 'User Not Found' });

  res.send({ role: user.role });
});


app.get('/admin/medicines', verifyToken, verifyAdmin, async (req, res) => {
  const medicines = await medicinesCollection.find().toArray();
  res.json(medicines);
});


app.post('/medicines', verifyToken, verifySeller, async (req, res) => {
  const newMedicine = req.body;
  const email = req.user?.email;
  console.log("User from token:", req.user);

  if (!email) return res.status(401).json({ message: "Unauthorized" });

  if (!newMedicine.name || !newMedicine.image)
    return res.status(400).json({ message: "Name and image are required" });

  newMedicine.sellerEmails = newMedicine.sellerEmails || [];

  if (!newMedicine.sellerEmails.includes(email)) {
    newMedicine.sellerEmails.push(email);
  }

  newMedicine.inSlider = false;
  newMedicine.createdAt = new Date();

  try {
    const result = await medicinesCollection.insertOne(newMedicine);
    res.status(201).json({ insertedId: result.insertedId });
  } catch (error) {
    console.error("Error inserting medicine:", error);
    res.status(500).json({ message: "Failed to save medicine" });
  }
});


app.get('/medicines', verifyToken, verifySeller, async (req, res) => {
  try {
    const email = req.user.email;
    const medicines = await medicinesCollection
      .find({ sellerEmails: email })
      .toArray();
    res.json(medicines);
  } catch (error) {
    console.error("Error fetching medicines:", error);
    res.status(500).json({ message: "Failed to fetch medicines" });
  }
});


// Add this new endpoint to your Express server file (app.js or server.js)

// Get all medicines with a discount
app.get('/discount-medicines', async (req, res) => {
  try {
    const discountedMedicines = await medicinesCollection.find({ discount: { $gt: 0 } }).toArray();
    res.json(discountedMedicines);
  } catch (error) {
    console.error('Error fetching discounted medicines:', error);
    res.status(500).json({ message: 'Failed to fetch discounted medicines' });
  }
});


app.patch('/quantity-update/:id', verifyToken, verifySeller, async (req, res) => {
  try {
    const { id } = req.params;
    const { quantityToUpdate, status } = req.body;

    if (quantityToUpdate == null || !status) {
      return res.status(400).send({ message: 'Quantity and status are required' });
    }

    const filter = { _id: new ObjectId(id) };
    const updateDoc =
      status === 'increase'
        ? { $inc: { quantity: quantityToUpdate } }
        : { $inc: { quantity: -quantityToUpdate } };

    const result = await medicinesCollection.updateOne(filter, updateDoc);

    if (result.matchedCount === 0) {
      return res.status(404).send({ message: 'Medicine not found' });
    }

    res.send({ success: true, result });
  } catch (error) {
    console.error('Error updating quantity:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});


app.post('/cart-add/:medicineId', verifyToken, async (req, res) => {
  try {
    const { medicineId } = req.params;
    const email = req.user.email;

    const medicine = await medicinesCollection.findOne({ _id: new ObjectId(medicineId) });
    if (!medicine) return res.status(404).send({ message: 'Medicine not found' });

    const user = await usersCollection.findOne({ email });
    if (!user) return res.status(404).send({ message: 'User not found' });

    const existingItem = user.cart.find(item => item.medicineId === medicineId);

    if (existingItem) {
      await usersCollection.updateOne(
        { email, 'cart.medicineId': medicineId },
        { $inc: { 'cart.$.quantity': 1 } }
      );
    } else {
      await usersCollection.updateOne(
        { email },
        { 
          $push: { 
            cart: {
              medicineId,
              quantity: 1,
              name: medicine.name, 
              price: medicine.price
            }
          } 
        }
      );
    }
    res.send({ success: true, message: 'Item added to cart' });
  } catch (error) {
    console.error('Error adding item to cart:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});


app.patch('/cart-update/:medicineId', verifyToken, async (req, res) => {
  try {
    const { medicineId } = req.params;
    const { newQuantity } = req.body;
    const email = req.user.email;

    if (newQuantity == null || newQuantity < 1) {
      return res.status(400).send({ message: 'Invalid quantity' });
    }

    const result = await usersCollection.updateOne(
      { email, 'cart.medicineId': medicineId },
      { $set: { 'cart.$.quantity': newQuantity } }
    );

    if (result.modifiedCount === 0) {
      return res.status(404).send({ message: 'Item not found in cart' });
    }

    res.send({ success: true, message: 'Quantity updated' });
  } catch (error) {
    console.error('Error updating cart quantity:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});


app.delete('/cart-clear', verifyToken, async (req, res) => {
  try {
    const email = req.user.email;
    await usersCollection.updateOne({ email }, { $set: { cart: [] } });
    res.send({ success: true, message: 'Cart cleared' });
  } catch (error) {
    console.error('Error clearing cart:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});


app.patch('/medicines/:id/toggle-slider', verifyToken, verifyAdmin, async (req, res) => {
  const { id } = req.params;
  const medicine = await medicinesCollection.findOne({ _id: new ObjectId(id) });
  if (!medicine) return res.status(404).send({ message: 'Medicine not found' });

  const updated = await medicinesCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: { inSlider: !medicine.inSlider } }
  );

  res.send({ success: true, inSlider: !medicine.inSlider });
});

app.get('/slider-medicines', async (req, res) => {
  const sliderMedicines = await medicinesCollection.find({ inSlider: true }).toArray();
  res.json(sliderMedicines);
});


app.get('/all-users', verifyToken, async (req, res) => {
  try {
    const filter = { email: { $ne: req.user.email } }; 
    const users = await usersCollection.find(filter).toArray();
    res.send(users);
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: 'Server error' });
  }
});


app.patch('/user/role/update/:email', verifyToken, async (req, res) => {
  const email = req.params.email.trim().toLowerCase();
  const { role } = req.body;

  const result = await usersCollection.updateOne(
    { email },
    { $set: { role, status: 'verified' } }
  );

  res.send(result);
});

// Get all categories (Admin only)


// Add a new category (Admin only)
app.get("/categories",  async (req, res) => {
  try {
    const categories = await categoriesCollection
      .aggregate([
        {
          $group: {
            _id: "$categoryName", // group by categoryName
            categoryName: { $first: "$categoryName" }, // pick the first name
            categoryImage: { $first: "$categoryImage" }, // pick the first product image
          },
        },
        { $sort: { categoryName: 1 } }, // optional: sort alphabetically
      ])
      .toArray();

    res.json(categories);
  } catch (error) {
    console.error("Error fetching categories:", error);
    res.status(500).send({ message: "Internal Server Error" });
  }
});
app.post('/categories',  async (req, res) => {
  try {
    const newCategory = req.body;

    if (!newCategory.categoryName || !newCategory.categoryImage) {
      return res.status(400).send({ message: 'Category name and image are required' });
    }

    const result = await categoriesCollection.insertOne(newCategory);
    res.status(201).send({ success: true, insertedId: result.insertedId });
  } catch (error) {
    console.error('Error adding category:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});


// Update a category (Admin only)
app.patch('/categories/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const updatedData = req.body;
    const result = await categoriesCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: updatedData }
    );
    if (result.matchedCount === 0) {
      return res.status(404).send({ message: 'Category not found' });
    }
    res.send({ success: true, result });
  } catch (error) {
    console.error('Error updating category:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});

// Delete a category (Admin only)
app.delete('/categories/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await categoriesCollection.deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      return res.status(404).send({ message: 'Category not found' });
    }
    res.send({ success: true, message: 'Category deleted' });
  } catch (error) {
    console.error('Error deleting category:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});







app.get('/', (req, res) => {
  res.send('Medinest server is running');
});


app.listen(port, () => {
  console.log(`Server is listening on port ${port}`);
});






