// QUERY 7: Customer Analytics & Recommendations

db.past_order.aggregate([

  {
    $facet: {
      grand_total: [
        { $match: { customer_id: "CUST009" } },
        { $project: {
            customer_id: 1,
            all_items: {
              $concatArrays: [
                { $ifNull: ["$items.fresh", []] },
                { $ifNull: ["$items.others", []] }
              ]
            }
          }
        },
        { $unwind: "$all_items" },
        {
          $lookup: {
            from: "products",
            localField: "all_items.product_id",
            foreignField: "product_id",
            as: "product_info"
          }
        },
        { $addFields: { product_info: { $arrayElemAt: ["$product_info", 0] } } },
        {
          $group: {
            _id: null,
            distinct_products_count: { $addToSet: "$all_items.product_id" },
            grand_total_quantity: { $sum: "$all_items.quantity" },
            grand_total_spent: { $sum: { $multiply: ["$all_items.quantity", "$product_info.price_to_customer"] } }
          }
        },
        {
          $project: {
            _id: 0,
            distinct_products_count: { $size: "$distinct_products_count" },
            grand_total_quantity: 1,
            grand_total_spent: 1
          }
        }
      ],

      // Category-level breakdown

      category_analysis: [
        { $match: { customer_id: "CUST009" } },
        { $project: {
            customer_id: 1,
            all_items: {
              $concatArrays: [
                { $ifNull: ["$items.fresh", []] },
                { $ifNull: ["$items.others", []] }
              ]
            }
          }
        },
        { $unwind: "$all_items" },
        {
          $lookup: {
            from: "products",
            localField: "all_items.product_id",
            foreignField: "product_id",
            as: "product_info"
          }
        },
        { $addFields: {
            product_info: { $arrayElemAt: ["$product_info", 0] }
          }
        },
        {
          $addFields: {
            category_or_type: {
              $ifNull: ["$product_info.type", "Unknown"]
            }
          }
        },
        {
          $group: {
            _id: "$category_or_type",
            total_quantity: { $sum: "$all_items.quantity" },
            total_spent: { $sum: { $multiply: ["$all_items.quantity", "$product_info.price_to_customer"] } },
            purchased_products: { $addToSet: "$all_items.product_id" }
          }
        },

        { $sort: { total_spent: -1, total_quantity: -1 } },
        {
          $addFields: {
            spending_percentage: {
              $round: [
                {
                  $multiply: [
                    { $divide: ["$total_spent", 12497.32] },
                    100
                  ]
                },
                1
              ]
            }
          }
        },

        // Highly-rated products by this customer
        {
          $lookup: {
            from: "rating",
            let: { cat: "$_id", purchased: "$purchased_products" },
            pipeline: [
              { $match: { $expr: { $eq: ["$customer_id", "CUST009"] } } },
              {
                $lookup: {
                  from: "products",
                  localField: "product_id",
                  foreignField: "product_id",
                  as: "product_info"
                }
              },
              { $addFields: { product_info: { $arrayElemAt: ["$product_info", 0] } } },
              {
                $addFields: {
                  category_or_type: {
                    $ifNull: ["$product_info.type", "Unknown"]
                  }
                }
              },
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$category_or_type", "$$cat"] },
                      { $gte: ["$rating", 4] }
                    ]
                  }
                }
              },
              { $project: { _id: 0, product_id: 1, product_name: "$product_info.name", rating: 1 } }
            ],
            as: "highly_rated_products"
          }
        },

        // Recommended products based on others' ratings
        {
          $lookup: {
            from: "rating",
            let: { cat: "$_id", purchased: "$purchased_products" },
            pipeline: [
              {
                $lookup: {
                  from: "products",
                  localField: "product_id",
                  foreignField: "product_id",
                  as: "product_info"
                }
              },
              { $addFields: { product_info: { $arrayElemAt: ["$product_info", 0] } } },
              {
                $addFields: {
                  category_or_type: {
                    $ifNull: ["$product_info.type", "Unknown"]
                  }
                }
              },
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$category_or_type", "$$cat"] },
                      { $not: { $in: ["$product_id", "$$purchased"] } },
                      { $ne: ["$customer_id", "CUST009"] }  
                    ]
                  }
                }
              },
              {
                $group: {
                  _id: "$product_id",
                  product_name: { $first: "$product_info.name" },
                  avg_rating: { $avg: "$rating" },
                  total_ratings: { $sum: 1 }
                }
              },
              { $sort: { avg_rating: -1, total_ratings: -1 } },
              { $limit: 3 },
              { $project: { _id: 0, product_id: "$_id", product_name: 1, avg_rating: 1, total_ratings: 1 } }
            ],
            as: "recommended_products"
          }
        },

        {
          $project: {
            _id: 0,
            category: "$_id",
            total_quantity: 1,
            total_spent: 1,
            spending_percentage: 1,
            purchased_products: 1,
            highly_rated_products: 1,
            recommended_products: 1
          }
        }
      ]
    }
  }
]);