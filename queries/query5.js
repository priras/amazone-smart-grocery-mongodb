db.rating.aggregate([
  // Step 1: find the latest recommendation this customer made(using customer005 as example)
  {
    $match: {
      customer_id: "CUST003", 
      has_recommended: true
    }
  },
  { $sort: { review_date: -1 } },
  { $limit: 1 },
  // Step 2: get the type of the recommended product
  {
    $lookup: {
      from: "products",
      localField: "product_id",
      foreignField: "product_id",
      as: "recommended_product"
    }
  },
  { $unwind: "$recommended_product" },
  
  // Step 3: collect information of the recommended product
  {
    $group: {
      _id: "$customer_id",
      recommended_product_id: { $first: "$product_id" },
      recommended_product_name: { $first: "$recommended_product.name" },
      product_type: { $first: "$recommended_product.type" }
    }
  },
  // Step 4: use information found to search for the information of the same-type products recommended by other customers
  {
    $lookup: {
      from: "rating",
      let: { 
        rec_product: "$recommended_product_id",
        rec_type: "$product_type"
      },
      pipeline: [
        {
          $match: {
            has_recommended: true
          }
        },
        {
          $lookup: {
            from: "products",
            localField: "product_id",
            foreignField: "product_id",
            as: "product"
          }
        },
        { $unwind: "$product" },
        {
          $match: {
            $expr: {
              $and: [
                { $eq: ["$product.type", "$$rec_type"] },
                { $ne: ["$product_id", "$$rec_product"] }
              ]
            }
          }
        },
        {
          $group: {
            _id: "$product_id",
            name: { $first: "$product.name" },
            type: { $first: "$product.type" },
            avg_rating: { $first: "$product.avg_rating" },
            price: { $first: "$product.price_to_customer" },
            recommendation_count: { $sum: 1 }
          }
        },
        {
          $sort: {
            recommendation_count: -1,
            avg_rating: -1
          }
        },
        { $limit: 3 }
      ],
      as: "recommendations"
    }
  },
  // Step 5: display the result of this query
  { $unwind: "$recommendations" },
  { $replaceRoot: { newRoot: "$recommendations" } },
  {
    $project: {
      _id: 0,
      name: "$name",
      product_id: "$_id",
      type: "$type",
      price: "$price",
      avg_rating: "$avg_rating",
      recommendation_count: "$recommendation_count"
    }
  }
])
  