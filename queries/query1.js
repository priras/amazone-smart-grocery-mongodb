//Query-1: Instant grocery delivery workflow

db.current_order.aggregate([
  // Find any order with fresh products
  {
    $match: {
      "items.fresh.0": { $exists: true },
      order_status: "Ordered"
    }
  },
  { $limit: 1 },
 
  // Get customer details
  {
    $lookup: {
      from: "customers",
      localField: "customer_id",
      foreignField: "customer_id",
      as: "customer"
    }
  },
  { $unwind: "$customer" },
 
  // delivery address
  {
    $lookup: {
      from: "customer_address",
      localField: "address_id",
      foreignField: "address_id",
      as: "address"
    }
  },
  { $unwind: "$address" },
 
  // Get first fresh product
  { $unwind: "$items.fresh" },
  { $limit: 1 },
  {
    $lookup: {
      from: "products",
      localField: "items.fresh.product_id",
      foreignField: "product_id",
      as: "product"
    }
  },
  { $unwind: "$product" },
 
  // Extract customer's postcode district
  {
    $addFields: {
      customer_postcode_district: {
        $arrayElemAt: [{ $split: ["$address.postcode", " "] }, 0]
      }
    }
  },
 
  // Find store in same district
  {
    $lookup: {
      from: "stores",
      let: { customerDistrict: "$customer_postcode_district" },
      pipeline: [
        {
          $addFields: {
            store_district: {
              $arrayElemAt: [{ $split: ["$postcode", " "] }, 0]
            }
          }
        },
        {
          $match: {
            $expr: { $eq: ["$store_district", "$$customerDistrict"] }
          }
        },
        { $limit: 1 }
      ],
      as: "store"
    }
  },
  { $unwind: "$store" },
 
  // Find available partner with calculated average rating
  {
    $lookup: {
      from: "partner_delivery",
      let: { customerDistrict: "$customer_postcode_district" },
      pipeline: [
        // Availability check
        {
          $match: {
            $or: [
              { status: "idle" },
              {
                status: "active",
                on_delivery_errand: false
              }
            ]
          }
        },
        {
          $addFields: {
            partner_district: {
              $arrayElemAt: [{ $split: ["$current_location.postcode", " "] }, 0]
            }
          }
        },
        // Match district
        {
          $match: {
            $expr: { $eq: ["$partner_district", "$$customerDistrict"] }
          }
        },
        // Get ALL deliveries for this partner to calculate average rating
        {
          $lookup: {
            from: "partner_delivery",
            let: { pid: "$partner_id" },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ["$partner_id", "$$pid"] },
                  rating: { $exists: true, $ne: null }
                }
              },
              {
                $group: {
                  _id: "$partner_id",
                  average_rating: { $avg: "$rating" },
                  total_deliveries: { $sum: 1 },
                  latest_delivery: { $max: "$date" }
                }
              }
            ],
            as: "delivery_stats"
          }
        },
        { $unwind: { path: "$delivery_stats", preserveNullAndEmptyArrays: true } },
        // Get partner information
        {
          $lookup: {
            from: "partner_information",
            localField: "partner_id",
            foreignField: "partner_id",
            as: "partner_info"
          }
        },
        { $unwind: "$partner_info" },
        { $limit: 1 }
      ],
      as: "partner"
    }
  },
  { $unwind: "$partner" },
 
  // Calculate ETA
  {
    $addFields: {
      eta_minutes: {
        $cond: {
          if: { $eq: ["$partner.partner_district", "$customer_postcode_district"] },
          then: 30,
          else: 45
        }
      },
      current_time: new Date(),
      pickup_time: { $dateAdd: { startDate: new Date(), unit: "minute", amount: 5 } },
      delivery_time: {
        $dateAdd: {
          startDate: new Date(),
          unit: "minute",
          amount: {
            $cond: {
              if: { $eq: ["$partner.partner_district", "$customer_postcode_district"] },
              then: 30,
              else: 45
            }
          }
        }
      }
    }
  },
 
  // project output
  {
    $project: {
      _id: 0,
    
      product_ordered: {
        product_id: "$product.product_id",
        product_name: "$product.name",
        product_type: "$product.type",
        quantity: "$items.fresh.quantity",
        price: "$product.price_to_customer"
      },
    
      pickup_store: {
        store_id: "$store.store_id",
        store_name: "$store.name",
        address: "$store.address",
        postcode: "$store.postcode",
        location: "$store.location"
      },
      assigned_delivery_partner: {
        partner_id: "$partner.partner_id",
        partner_name: "$partner.partner_info.name",
        partner_location: "$partner.current_location.area_name",
        district: "$partner.partner_district",
        status: "$partner.status",
        on_delivery_errand: "$partner.on_delivery_errand",
        // Average rating calculated from all deliveries
        average_rating: {
          $round: [{ $ifNull: ["$partner.delivery_stats.average_rating", 0] }, 1]
        },
        total_completed_deliveries: {
          $ifNull: ["$partner.delivery_stats.total_deliveries", 0]
        },
        reliability: {
          $cond: {
            if: { $gt: [{ $ifNull: ["$partner.delivery_stats.total_deliveries", 0] }, 10] },
            then: "Experienced",
            else: {
              $cond: {
                if: { $gt: [{ $ifNull: ["$partner.delivery_stats.total_deliveries", 0] }, 0] },
                then: "New",
                else: "First Delivery"
              }
            }
          }
        }
      },
      delivery_schedule: {
        order_assigned_at: "$current_time",
        estimated_pickup_time: "$pickup_time",
        estimated_delivery_time: "$delivery_time",
        eta_minutes: "$eta_minutes"
      }
    }
  }
])
