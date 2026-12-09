// =====================================================================
// bookcat-api: everything in one app.js (Sessions 1 to 6 + Lab 11)
// Needs: npm install express mssql joi dotenv
// and your own dbConfig.js next to this file.
// =====================================================================

const express = require('express');
const sql = require('mssql');
const dbConfig = require('./dbConfig');
const Joi = require('joi'); // Session 4: validation (npm install joi)

const app = express();
const port = 3000;

// Lets routes read JSON sent in the request body as req.body.
// This line must come before the routes.
app.use(express.json());

// Session 1 OAL: the first two routes.
app.get('/', (req, res) => {
  res.send('Welcome to the Book Category API');
});

const categories = [
  { id: 1, name: 'Fiction' },
  { id: 2, name: 'Non-Fiction' },
  { id: 3, name: 'Biography' },
];

app.get('/categories', (req, res) => {
  res.json(categories);
});

// ---------------------------------------------------------------------
app.get('/about', (req, res) => {
  res.send('Hi, I am BK. I am learning back end development.');
});

// ---------------------------------------------------------------------
// Session 2 IPL: routes that read and write the Author table in the
// NP Bookstore database (AuthorID smallint, Name varchar(50)).
// Every route follows the same shape:
//   read the request, connect, run the query, send a response,
//   and always close the connection in finally.
// ---------------------------------------------------------------------

// GET /authors: all authors.
app.get('/authors', async (req, res) => {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const result = await connection
      .request()
      .query('SELECT AuthorID, Name FROM Author');
    res.status(200).json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('Error closing connection:', closeErr);
      }
    }
  }
});

// GET /authors/:id: one author.
app.get('/authors/:id', async (req, res) => {
  // req.params.id is always a string, so convert it first.
  const authorId = parseInt(req.params.id);
  if (isNaN(authorId)) {
    return res.status(400).json({ error: 'Invalid id' });
  }

  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const request = connection.request();
    request.input('id', authorId);
    const result = await request.query(
      'SELECT AuthorID, Name FROM Author WHERE AuthorID = @id'
    );
    if (!result.recordset[0]) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.status(200).json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('Error closing connection:', closeErr);
      }
    }
  }
});

// POST /authors: add an author.
// No NP Bookstore primary key is IDENTITY, so the client sends the id.
// A duplicate id breaks the primary key and ends up in catch as a 500.
app.post('/authors', async (req, res) => {
  const { id, name } = req.body;

  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const request = connection.request();
    request.input('id', id);
    request.input('name', name);
    const result = await request.query(
      'INSERT INTO Author (AuthorID, Name) OUTPUT INSERTED.* VALUES (@id, @name)'
    );
    // OUTPUT INSERTED.* returns the row exactly as stored.
    res.status(201).json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('Error closing connection:', closeErr);
      }
    }
  }
});

// PUT /authors/:id: change an author's name.
// The URL (req.params) picks the row. The body (req.body) carries the new value.
app.put('/authors/:id', async (req, res) => {
  const authorId = parseInt(req.params.id);
  if (isNaN(authorId)) {
    return res.status(400).json({ error: 'Invalid id' });
  }
  const { name } = req.body;

  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const request = connection.request();
    request.input('id', authorId);
    request.input('name', name);
    const result = await request.query(
      'UPDATE Author SET Name = @name WHERE AuthorID = @id'
    );
    // An UPDATE that matches no row is not an error to SQL Server,
    // so the route has to check.
    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.status(200).json({ AuthorID: authorId, Name: name });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('Error closing connection:', closeErr);
      }
    }
  }
});

// DELETE /authors/:id: remove an author.
// An author who is referenced in BookAuthor is refused by the foreign key,
// which ends up in catch as a 500.
app.delete('/authors/:id', async (req, res) => {
  const authorId = parseInt(req.params.id);
  if (isNaN(authorId)) {
    return res.status(400).json({ error: 'Invalid id' });
  }

  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const request = connection.request();
    request.input('id', authorId);
    const result = await request.query(
      'DELETE FROM Author WHERE AuthorID = @id'
    );
    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Not found' });
    }
    // 204 means success with no body, so this is the one response without .json().
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('Error closing connection:', closeErr);
      }
    }
  }
});

// ---------------------------------------------------------------------
// Session 2 Practice: Publisher routes (PublisherID smallint, Name varchar)
// ---------------------------------------------------------------------
async function withDb(work) {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    return await work(connection);
  } finally {
    if (connection) await connection.close();
  }
}

// GET /publishers: all publishers.
app.get('/publishers', async (req, res) => {
  try {
    const result = await withDb((c) =>
      c.request().query('SELECT PublisherID, Name FROM Publisher')
    );
    res.status(200).json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /publishers/:id: one publisher.
app.get('/publishers/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid id' });
  try {
    const result = await withDb((c) =>
      c.request().input('id', sql.SmallInt, id)
        .query('SELECT PublisherID, Name FROM Publisher WHERE PublisherID = @id')
    );
    if (!result.recordset[0]) return res.status(404).json({ error: 'Not found' });
    res.status(200).json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /publishers: the client sends id and name (no IDENTITY column).
app.post('/publishers', async (req, res) => {
  const { id, name } = req.body;
  try {
    const result = await withDb((c) =>
      c.request()
        .input('id', sql.SmallInt, id)
        .input('name', sql.VarChar(50), name)
        .query('INSERT INTO Publisher (PublisherID, Name) OUTPUT INSERTED.* VALUES (@id, @name)')
    );
    res.status(201).json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /publishers/:id: URL picks the row, body carries the new name.
app.put('/publishers/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid id' });
  const { name } = req.body;
  try {
    const result = await withDb((c) =>
      c.request()
        .input('id', sql.SmallInt, id)
        .input('name', sql.VarChar(50), name)
        .query('UPDATE Publisher SET Name = @name WHERE PublisherID = @id')
    );
    if (result.rowsAffected[0] === 0) return res.status(404).json({ error: 'Not found' });
    res.status(200).json({ PublisherID: id, Name: name });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /publishers/:id: 204, no body.
app.delete('/publishers/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: 'Invalid id' });
  try {
    const result = await withDb((c) =>
      c.request().input('id', sql.SmallInt, id)
        .query('DELETE FROM Publisher WHERE PublisherID = @id')
    );
    if (result.rowsAffected[0] === 0) return res.status(404).json({ error: 'Not found' });
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ---------------------------------------------------------------------
// Lab 6 and Lab 10: Book routes
// ---------------------------------------------------------------------

// ---------------------------------------------------------------------
// GET /books  and  GET /books?title=...
//
// ?title= is optional. Check first: no title, no WHERE clause.
// The title is still bound with .input(), so a search never becomes SQL.
// ---------------------------------------------------------------------
app.get('/books', async (req, res) => {
  const { title } = req.query;
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const request = connection.request();
    let query = 'SELECT ISBN, Title, YearPublish, PublisherID, BookCat FROM Book';
    if (title) {                                                       // only when given
      query += " WHERE Title LIKE '%' + @title + '%'";
      request.input('title', sql.VarChar(200), title);
    }
    const result = await request.query(query);
    res.status(200).json(result.recordset);                            // [] is still 200
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('Error closing connection:', closeErr);
      }
    }
  }
});

// ---------------------------------------------------------------------
// GET /books/:isbn
// The ISBN is text: bind it with sql.Char(10), never parseInt.
// An empty recordset means 404.
// ---------------------------------------------------------------------
app.get('/books/:isbn', async (req, res) => {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const request = connection.request();
    request.input('isbn', sql.Char(10), req.params.isbn);
    const result = await request.query(
      'SELECT ISBN, Title, YearPublish, PublisherID, BookCat FROM Book WHERE ISBN = @isbn'
    );
    if (!result.recordset[0]) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.status(200).json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('Error closing connection:', closeErr);
      }
    }
  }
});

// ---------------------------------------------------------------------
// POST /books
// Two writes, one decision: Book and BookAuthor are both saved, or
// neither is. BOTH requests come from transaction.request().
// ---------------------------------------------------------------------
app.post('/books', async (req, res) => {
  const { isbn, title, yearPublish, publisherId, bookCat, authorId } = req.body;
  let connection;
  let transaction;
  try {
    connection = await sql.connect(dbConfig);
    transaction = new sql.Transaction(connection);
    await transaction.begin();

    const bookRequest = transaction.request();          // <-- inside the transaction
    bookRequest.input('isbn', sql.Char(10), isbn);
    bookRequest.input('title', sql.VarChar(200), title);
    bookRequest.input('yearPublish', sql.Char(4), yearPublish);
    bookRequest.input('publisherId', sql.SmallInt, publisherId);
    bookRequest.input('bookCat', sql.Char(2), bookCat);
    const bookResult = await bookRequest.query(
      `INSERT INTO Book (ISBN, Title, YearPublish, PublisherID, BookCat)
       OUTPUT INSERTED.*
       VALUES (@isbn, @title, @yearPublish, @publisherId, @bookCat)`
    );

    const authorRequest = transaction.request();        // <-- inside the transaction
    authorRequest.input('isbn', sql.Char(10), isbn);
    authorRequest.input('authorId', sql.SmallInt, authorId);
    await authorRequest.query(
      'INSERT INTO BookAuthor (ISBN, AuthorID) VALUES (@isbn, @authorId)'
    );

    await transaction.commit();                         // both rows, together
    res.status(201).json(bookResult.recordset[0]);
  } catch (err) {
    console.error(err);
    if (transaction) {
      try {
        await transaction.rollback();                   // undoes BOTH inserts
      } catch (rollbackErr) {
        console.error('Error rolling back:', rollbackErr);
      }
    }
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('Error closing connection:', closeErr);
      }
    }
  }
});

// ---------------------------------------------------------------------
// Lab 7: one copy of a book (ISBN + CopyNo together)
// ---------------------------------------------------------------------

// ---------------------------------------------------------------------
// GET /books/:isbn/copies/:copyNo
// A composite key: ISBN and CopyNo together find one BookCopy row.
// Both are bound, and the WHERE uses both.
// ---------------------------------------------------------------------
app.get('/books/:isbn/copies/:copyNo', async (req, res) => {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const request = connection.request();
    request.input('isbn', sql.Char(10), req.params.isbn);
    request.input('copyNo', sql.TinyInt, req.params.copyNo);
    const result = await request.query(
      `SELECT ISBN, CopyNo, RentalRate, Status
       FROM BookCopy
       WHERE ISBN = @isbn AND CopyNo = @copyNo`
    );
    if (!result.recordset[0]) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.status(200).json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('Error closing connection:', closeErr);
      }
    }
  }
});

// ---------------------------------------------------------------------
// DELETE /books/:isbn/copies/:copyNo
// Both parts of the key in the WHERE, so exactly one copy goes.
// ---------------------------------------------------------------------
app.delete('/books/:isbn/copies/:copyNo', async (req, res) => {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const request = connection.request();
    request.input('isbn', sql.Char(10), req.params.isbn);
    request.input('copyNo', sql.TinyInt, req.params.copyNo);
    const result = await request.query(
      'DELETE FROM BookCopy WHERE ISBN = @isbn AND CopyNo = @copyNo'
    );
    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeErr) {
        console.error('Error closing connection:', closeErr);
      }
    }
  }
});

// ---------------------------------------------------------------------
// Labs 8 and 9: Joi schemas, helpers, rate, rent and return
// ---------------------------------------------------------------------

// ---------------------------------------------------------------------
// Joi schemas
// copySchema checks the PATH (isbn + copyNo together, like the composite
// key). rateSchema checks the BODY of the rate change.
// Path values arrive as strings; Joi turns "2" into 2 and hands the clean
// values back in `value`.
// ---------------------------------------------------------------------
const copySchema = Joi.object({
  isbn: Joi.string().length(10).required(),
  copyNo: Joi.number().integer().min(1).required(),
});

const rateSchema = Joi.object({
  rentalRate: Joi.number().min(2.5).required(),   // mirrors CHECK (RentalRate >= 2.50)
});

// ---------------------------------------------------------------------
// Helpers: one looks, one writes
// No req, no res: helpers only talk to the database. Any error they hit
// goes up to the route's catch.
// ---------------------------------------------------------------------

// Looks. null = no such copy, true = free (Status 'D'), false = taken.
async function checkAvailable(isbn, copyNo) {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const result = await connection
      .request()
      .input('isbn', sql.Char(10), isbn)
      .input('copyNo', sql.TinyInt, copyNo)
      .query('SELECT Status FROM BookCopy WHERE ISBN = @isbn AND CopyNo = @copyNo');
    if (result.recordset.length === 0) return null;
    return result.recordset[0].Status === 'D';
  } finally {
    if (connection) await connection.close();
  }
}

// Writes: rented.
async function markRented(isbn, copyNo) {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    await connection
      .request()
      .input('isbn', sql.Char(10), isbn)
      .input('copyNo', sql.TinyInt, copyNo)
      .query("UPDATE BookCopy SET Status = 'M' WHERE ISBN = @isbn AND CopyNo = @copyNo");
  } finally {
    if (connection) await connection.close();
  }
}

// Writes: back on the shelf.
async function markReturned(isbn, copyNo) {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    await connection
      .request()
      .input('isbn', sql.Char(10), isbn)
      .input('copyNo', sql.TinyInt, copyNo)
      .query("UPDATE BookCopy SET Status = 'D' WHERE ISBN = @isbn AND CopyNo = @copyNo");
  } finally {
    if (connection) await connection.close();
  }
}

// Writes: a new rental rate. Returns the updated row, or null if no such copy.
async function updateRate(isbn, copyNo, rentalRate) {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const result = await connection
      .request()
      .input('isbn', sql.Char(10), isbn)
      .input('copyNo', sql.TinyInt, copyNo)
      .input('rentalRate', sql.SmallMoney, rentalRate)
      .query(
        `UPDATE BookCopy SET RentalRate = @rentalRate
         OUTPUT INSERTED.*
         WHERE ISBN = @isbn AND CopyNo = @copyNo`
      );
    return result.recordset[0] || null;
  } finally {
    if (connection) await connection.close();
  }
}

// ---------------------------------------------------------------------
// PUT /books/:isbn/copies/:copyNo/rent
//
// Check the shape (Joi, 400), check the row (404), check the state (409),
// and only then write (200). Any database failure: your own 500.
// ---------------------------------------------------------------------
app.put('/books/:isbn/copies/:copyNo/rent', async (req, res) => {
  const { error, value } = copySchema.validate(req.params);          // shape first
  if (error) return res.status(400).json({ error: error.details[0].message });
  try {
    const available = await checkAvailable(value.isbn, value.copyNo);  // look
    if (available === null) return res.status(404).json({ error: 'Not found' });
    if (available === false) return res.status(409).json({ error: 'Copy is already rented' });
    await markRented(value.isbn, value.copyNo);                        // then write
    res.status(200).json({ ISBN: value.isbn, copyNo: value.copyNo, Status: 'M' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------------------------------------------------------------------
// PUT /books/:isbn/copies/:copyNo/return
// The rent route the other way round.
// ---------------------------------------------------------------------
app.put('/books/:isbn/copies/:copyNo/return', async (req, res) => {
  const { error, value } = copySchema.validate(req.params);
  if (error) return res.status(400).json({ error: error.details[0].message });
  try {
    const available = await checkAvailable(value.isbn, value.copyNo);
    if (available === null) return res.status(404).json({ error: 'Not found' });
    if (available === true) return res.status(409).json({ error: 'Copy is not rented' });
    await markReturned(value.isbn, value.copyNo);
    res.status(200).json({ ISBN: value.isbn, copyNo: value.copyNo, Status: 'D' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------------------------------------------------------------------
// PUT /books/:isbn/copies/:copyNo
//
// Joi checks the body BEFORE any query: 1.00 -> 400, {} -> 400,
// 3.50 -> 200. The database's CHECK constraint is still there behind it.
// ---------------------------------------------------------------------
app.put('/books/:isbn/copies/:copyNo', async (req, res) => {
  const params = copySchema.validate(req.params);
  if (params.error) return res.status(400).json({ error: params.error.details[0].message });
  const { error, value } = rateSchema.validate(req.body);              // body first
  if (error) return res.status(400).json({ error: error.details[0].message });
  try {
    const copy = await updateRate(params.value.isbn, params.value.copyNo, value.rentalRate);
    if (!copy) return res.status(404).json({ error: 'Not found' });
    res.status(200).json(copy);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ---------------------------------------------------------------------
// Lab 11: POST /books/:isbn/copies  (Add a Copy)
// Shape first (400), then the book (404), then the copy (409), then write (201).
// ---------------------------------------------------------------------
const addCopySchema = Joi.object({
  isbn: Joi.string().length(10).required(),
  copyNo: Joi.number().integer().min(1).max(255).required(),   // tinyint column
  rentalRate: Joi.number().min(2.5).required(),                // CHECK (RentalRate >= 2.50)
});

// Looks. null = no such book.
async function getBookByIsbn(isbn) {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const result = await connection
      .request()
      .input('isbn', sql.Char(10), isbn)
      .query('SELECT ISBN, Title FROM Book WHERE ISBN = @isbn');
    return result.recordset[0] || null;
  } finally {
    if (connection) await connection.close();
  }
}

// Looks. null = no such copy.
async function getCopy(isbn, copyNo) {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const result = await connection
      .request()
      .input('isbn', sql.Char(10), isbn)
      .input('copyNo', sql.TinyInt, copyNo)
      .query('SELECT ISBN, CopyNo, RentalRate, Status FROM BookCopy WHERE ISBN = @isbn AND CopyNo = @copyNo');
    return result.recordset[0] || null;
  } finally {
    if (connection) await connection.close();
  }
}

// Writes. Returns the new row.
async function addCopy(isbn, copyNo, rentalRate) {
  let connection;
  try {
    connection = await sql.connect(dbConfig);
    const result = await connection
      .request()
      .input('isbn', sql.Char(10), isbn)
      .input('copyNo', sql.TinyInt, copyNo)
      .input('rentalRate', sql.SmallMoney, rentalRate)
      .query(
        `INSERT INTO BookCopy (ISBN, CopyNo, RentalRate, Status, DateIn)
         OUTPUT INSERTED.*
         VALUES (@isbn, @copyNo, @rentalRate, 'D', CAST(GETDATE() AS date))`
      );
    return result.recordset[0];
  } finally {
    if (connection) await connection.close();
  }
}

app.post('/books/:isbn/copies', async (req, res) => {
  // isbn from the URL, copyNo and rentalRate from the body: one object, one check.
  const { error, value } = addCopySchema.validate({
    isbn: req.params.isbn,
    copyNo: req.body.copyNo,
    rentalRate: req.body.rentalRate,
  });
  if (error) return res.status(400).json({ error: error.details[0].message });   // 1. shape
  try {
    const book = await getBookByIsbn(value.isbn);
    if (book === null) return res.status(404).json({ error: 'Not found' });      // 2. book
    const existing = await getCopy(value.isbn, value.copyNo);
    if (existing !== null) return res.status(409).json({ error: 'Copy already exists' });  // 3. copy
    const copy = await addCopy(value.isbn, value.copyNo, value.rentalRate);      // 4. write
    res.status(201).json(copy);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.listen(port, () => {
  console.log(`bookcat-api listening on http://localhost:${port}`);
});