const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const jwt = require('jsonwebtoken');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');



dotenv.config();
const stripe = require('stripe')(process.env.STRIPE_ST_KEY)

const app = express();
const port = process.env.PORT || 3000;


app.use(
  cors({
    origin: ['http://localhost:5173', 'http://localhost:5174','https://courageous-vacherin-33de11.netlify.app' ],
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
let orderCollection;
// async function run() {
//   try {
    // await client.connect();
    const database = client.db('medinest');
    medicinesCollection = database.collection('medicines');
    usersCollection = database.collection('users');
   categoriesCollection = database.collection('categories');
   orderCollection=database.collection('orders')
//     await client.db('admin').command({ ping: 1 });
//     console.log('Connected to MongoDB!');
//   } catch (error) {
//     console.error('DB connection failed:', error);
//     process.exit(1); 
//   }
// }
// run().catch(console.dir);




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

app.get('/all-medicines', async (req, res) => {
  try {
    const medicines = await medicinesCollection.find().toArray();
    res.json(medicines);
  } catch (error) {
    console.error('Error fetching all medicines:', error);
    res.status(500).json({ message: 'Failed to fetch all medicines' });
  }
});



app.get('/admin/medicines', verifyToken, verifyAdmin, async (req, res) => {
  const medicines = await medicinesCollection.find().toArray();
  res.json(medicines);
});

app.post('/medicines', verifyToken, verifySeller, async (req, res) => {
  try {
    const newMedicine = req.body;
    const sellerEmail = req.user?.email;

    if (!sellerEmail) return res.status(401).json({ message: "Unauthorized" });
    if (!newMedicine.name || !newMedicine.image)
      return res.status(400).json({ message: "Name and image are required" });

    // Set single seller email
    newMedicine.sellerEmail = sellerEmail;

    newMedicine.inSlider = false;
    newMedicine.createdAt = new Date();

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
     
      .find({ sellerEmail: email })
      .toArray();
    res.json(medicines);
  } catch (error) {
    console.error("Error fetching medicines:", error);
    res.status(500).json({ message: "Failed to fetch medicines" });
  }
});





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


app.patch('/quantity-update/:id',   async (req, res) => {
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
     const email = req.user.email
     const medicine = await medicinesCollection.findOne({ _id: new ObjectId(medicineId) });
     if (!medicine) return res.status(404).send({ message: 'Medicine not found' })
     const user = await usersCollection.findOne({ email });
     if (!user) return res.status(404).send({ message: 'User not found' })
     const existingItem = user.cart.find(item => item.medicineId === medicineId)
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
       );  }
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


app.delete('/cart-clear',  async (req, res) => {
  try {
    const email = req.user.email;
    await usersCollection.updateOne({ email }, { $set: { cart: [] } });
    res.send({ success: true, message: 'Cart cleared' });
  } catch (error) {
    console.error('Error clearing cart:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});


app.patch('/medicines/:id/toggle-slider',  async (req, res) => {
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



app.get('/categories', async (req, res) => {
  try {
    const categories = await categoriesCollection
      .find({})
      .sort({ categoryName: 1 })
      .toArray();

    res.json(categories);
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});

// POST new category
app.post('/categories', async (req, res) => {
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

// PATCH update category
app.patch('/categories/:id', async (req, res) => {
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

// DELETE category
app.delete('/categories/:id', async (req, res) => {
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




app.get('/seller-medicines-for-ads', verifyToken, verifySeller, async (req, res) => {
  try {
    const email = req.user.email;

    const medicines = await medicinesCollection
      .find({ sellerEmail: email }) // ✅ using singular sellerEmail
      .project({ _id: 1, name: 1, image: 1, inSlider: 1, advertisementRequest: 1 })
      .toArray();

    res.json(medicines);
  } catch (error) {
    console.error('Error fetching seller medicines for ads:', error);
    res.status(500).json({ message: 'Failed to fetch medicines' });
  }
});


app.post('/request-advertisement', verifyToken, verifySeller, async (req, res) => {
  try {
    const { medicineId, adImage, adDescription } = req.body;
    const email = req.user.email;

    if (!medicineId || !adImage || !adDescription) {
      return res.status(400).json({
        message: 'Medicine ID, image, and description are required.',
      });
    }

    const result = await medicinesCollection.updateOne(
      {
        _id: new ObjectId(medicineId),
        sellerEmail: email, // ✅ singular sellerEmail
        'advertisementRequest.status': { $ne: 'pending' },
      },
      {
        $set: {
          advertisementRequest: {
            adImage,
            adDescription,
            status: 'pending',
            submittedAt: new Date(),
          },
        },
      }
    );

    if (result.matchedCount === 0) {
      const medicineExists = await medicinesCollection.findOne({
        _id: new ObjectId(medicineId),
      });

      if (!medicineExists) {
        return res.status(404).json({ message: 'Medicine not found.' });
      }

      if (medicineExists.sellerEmail !== email) {
        return res.status(403).json({
          message: 'Medicine does not belong to this seller.',
        });
      }

      if (medicineExists.advertisementRequest?.status === 'pending') {
        return res.status(409).json({
          message: 'An advertisement request for this medicine is already pending.',
        });
      }
    }

    res.status(200).json({
      success: true,
      message: 'Advertisement request submitted for review.',
    });
  } catch (error) {
    console.error('Error submitting advertisement request:', error);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

app.post('/create-payment-intent', async (req, res) => {
 
  const { totalPrice } = req.body;

  try {

    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(totalPrice * 100), 
      currency: 'usd', 
      automatic_payment_methods: {
        enabled: true,
      },
    });

  
    res.json({ clientSecret: paymentIntent.client_secret });
  } catch (e) {
  
    res.status(500).json({ error: e.message });
  }
});
// save order


app.post('/add-medicine', async (req, res) => {
    const medicineData = req.body;
    const sellerEmail = medicineData.sellerEmail; 

    const newMedicine = {
        ...medicineData,
        sellerEmail, 
        createdAt: new Date()
    };

    const result = await medicinesCollection.insertOne(newMedicine);
    res.send(result);
});


// Save order with status 'pending'
app.post('/save-order', async (req, res) => {
    const orderData = req.body;

    const newOrder = {
        ...orderData,
        status: 'pending',   // default status
        createdAt: new Date()
    };

    const result = await orderCollection.insertOne(newOrder);
    res.send(result);
});



//admin payment


app.get('/admin/all-orders', async (req, res) => {
  try {
    const orders = await orderCollection.find().toArray();
    res.json(orders);
  } catch (error) {
    console.error('Error fetching all orders:', error);
    res.status(500).json({ message: 'Failed to fetch all orders' });
  }
});

app.patch('/admin/orders/accept/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await orderCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { status: 'paid' } }
    );

    if (result.matchedCount === 0) {
      return res.status(404).send({ message: 'Order not found' });
    }
    res.send({ success: true, message: 'Order status updated to paid' });
  } catch (error) {
    console.error('Error accepting payment:', error);
    res.status(500).send({ message: 'Internal Server Error' });
  }
});

// New endpoint to get admin statistics
app.get('/admin/stats', async (req, res) => {
  try {
    const allOrders = await orderCollection.find().toArray();

    let totalRevenue = 0;
    let totalPaid = 0;
    let totalPending = 0;

    allOrders.forEach(order => {
      // Use optional chaining and default to 0 to handle missing `totalPrice`
      const price = order.totalPrice || 0;
      totalRevenue += price;

      if (order.status === 'paid') {
        totalPaid += price;
      } else {
        totalPending += price;
      }
    });

    res.json({
      totalRevenue: totalRevenue.toFixed(2),
      totalPaid: totalPaid.toFixed(2),
      totalPending: totalPending.toFixed(2),
    });
  } catch (error) {
    console.error('Error fetching admin statistics:', error);
    res.status(500).json({ message: 'Failed to fetch statistics' });
  }
});

// New endpoint to get sales history for a chart
app.get('/admin/sales-history', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(today.getDate() - 6);

 
    const salesHistory = await orderCollection.aggregate([
      {
        $match: {
          createdAt: { $gte: sevenDaysAgo },
          status: 'paid'
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt" }
          },
          dailySales: { $sum: "$totalPrice" }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]).toArray();

    // Fill in missing dates with zero sales
    const result = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(sevenDaysAgo);
      date.setDate(sevenDaysAgo.getDate() + i);
      const dateString = date.toISOString().slice(0, 10);
      
      const salesData = salesHistory.find(d => d._id === dateString);
      result.push({
        date: dateString,
        sales: salesData ? salesData.dailySales : 0
      });
    }

    res.json(result);

  } catch (error) {
    console.error('Error fetching sales history:', error);
    res.status(500).json({ message: 'Failed to fetch sales history' });
  }
});


//user history

app.get('/user/my-orders', async (req, res) => {
    const userEmail = req.query.email;
    if (!userEmail) {
        return res.status(400).send({ message: 'User email is required' });
    }
    try {
        const orders = await orderCollection.find({ userEmail }).toArray();
        res.send(orders);
    } catch (error) {
        console.error('Error fetching user orders:', error);
        res.status(500).send({ message: 'Internal Server Error' });
    }
});


// Endpoint to fetch a seller's complete payment history

app.get('/seller-orders', async (req, res) => {
  const sellerEmail = req.query.email;

  if (!sellerEmail) {
    return res.status(400).send({ error: 'Seller email required' });
  }

  const orders = await orderCollection
    .find({ "cart.sellerEmail": sellerEmail })
    .sort({ createdAt: -1 })
    .toArray();

  // Filter cart items for this seller only
  const filteredOrders = orders.map(order => ({
    ...order,
    cart: order.cart.filter(item => item.sellerEmail === sellerEmail)
  }));

  res.send(filteredOrders);
});
//seller homepage



app.get('/seller/stats', verifyToken, verifySeller, async (req, res) => {
  try {
    const sellerEmail = req.user.email;

    const orders = await orderCollection
      .find({ "cart.sellerEmail": sellerEmail })
      .toArray();

    let totalPaid = 0;
    let totalPending = 0;

    orders.forEach(order => {
      // Filter the items that belong to the current seller
      const sellerItems = order.cart.filter(item => item.sellerEmail === sellerEmail);
      
      const totalPriceForSeller = sellerItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
      
      if (order.status === 'paid') {
        totalPaid += totalPriceForSeller;
      } else {
        totalPending += totalPriceForSeller;
      }
    });

    res.json({
      totalPaid,
      totalPending,
    });

  } catch (error) {
    console.error('Error fetching seller stats:', error);
    res.status(500).json({ message: 'Failed to fetch seller statistics' });
  }
});









app.get('/', (req, res) => {
  res.send('Medinest server is running');
});


app.listen(port, () => {
  console.log(`Server is listening on port ${port}`);
});





