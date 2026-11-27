
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = process.env.CLOVER_BUSINESS_TOKEN;
  const merchantId = process.env.CLOVER_MERCHANT_ID;

  if (!token || !merchantId) {
    return res.status(500).json({
      success: false,
      error: "Clover environment variables are missing",
    });
  }

  try {
    const response = await fetch(
      `https://api.clover.com/v3/merchants/${encodeURIComponent(merchantId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "User-Agent": "PunjabiFusionGrill/1.0",
        },
      }
    );

    if (!response.ok) {
      return res.status(200).json({
        success: false,
        cloverStatus: response.status,
        error:
          response.status === 401
            ? "Authentication rejected"
            : response.status === 403
            ? "Permission denied"
            : response.status === 404
            ? "Merchant ID not found"
            : "Clover API request failed",
      });
    }

    const merchant = await response.json();

    return res.status(200).json({
      success: true,
      message: "Clover API connection successful",
      merchantName: merchant.name || "Merchant connected",
    });
  } catch (error) {
    console.error("Clover connection test failed:", error);

    return res.status(500).json({
      success: false,
      error: "Unable to connect to Clover",
    });
  }
}
