// QUERY 2: User Login & Location-Based Fresh Product Search

db.customers.aggregate([
  { $match: { customer_id: "CUST003" } },

  // Get address
  {
    $lookup: {
      from: "customer_address",
      localField: "customer_id",
      foreignField: "customer_id",
      pipeline: [{ $match: { type: "Shipping", is_primary: true } }],
      as: "address"
    }
  },
  { $unwind: "$address" },

  // Extract postcode district
  {
    $addFields: {
      postcode_district: {
        $let: {
          vars: { parts: { $split: ["$address.postcode", " "] } },
          in: { $arrayElemAt: ["$$parts", 0] }
        }
      }
    }
  },

  // Find stores in same district
  {
    $lookup: {
      from: "stores",
      let: { customerDistrict: "$postcode_district" },
      pipeline: [
        {
          $addFields: {
            store_district: {
              $let: {
                vars: { parts: { $split: ["$postcode", " "] } },
                in: { $arrayElemAt: ["$$parts", 0] }
              }
            }
          }
        },
        { $match: { $expr: { $eq: ["$store_district", "$$customerDistrict"] } } },
        { $unwind: "$items_available" },
        {
          $lookup: {
            from: "products",
            localField: "items_available.product_id",
            foreignField: "product_id",
            as: "product_info"
          }
        },
        { $unwind: "$product_info" },
        {
          $match: {
            "product_info.segment": "fresh",
            "product_info.expiry_date": { $gt: ISODate("2026-01-14") }
          }
        },
        {
          $group: {
            _id: {
              store_id: "$store_id",
              store_name: "$name",
              store_address: "$address",
              store_postcode: "$postcode"
            },
            products: {
              $push: {
                product_id: "$product_info.product_id",
                product_name: "$product_info.name",
                category: "$product_info.category",
                price: "$product_info.price_to_customer",
                quantity: "$items_available.quantity",
                expiry_date: "$product_info.expiry_date"
              }
            }
          }
        },
        {
          $project: {
            _id: 0,
            store_id: "$_id.store_id",
            store_name: "$_id.store_name",
            store_address: "$_id.store_address",
            store_postcode: "$_id.store_postcode",
            products: { $slice: ["$products", 3] },
            product_count: { $size: "$products" }
          }
        }
      ],
      as: "stores_with_products"
    }
  },

  {
    $project: {
      _id: 0,
      customer: {
        id: "$customer_id",
        name: "$name",
        email: "$contact.email",
        delivery_postcode: "$address.postcode"
      },
      search_summary: {
        location_criteria: { $concat: ["Stores in ", "$postcode_district", " district"] },
        total_stores_found: { $size: "$stores_with_products" },
        total_products_found: {
          $reduce: {
            input: "$stores_with_products",
            initialValue: 0,
            in: { $add: ["$$value", "$$this.product_count"] }
          }
        }
      },
      available_stores: "$stores_with_products"
    }
  }
])