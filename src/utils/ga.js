const axios = require("axios");

async function trackEvent(routePath, clientIp, userAgent, measurement_id, api_secret) {
  const url = `https://www.google-analytics.com/mp/collect?measurement_id=${measurement_id}&api_secret=${api_secret}`;

  const eventData = {
    client_id: "backend", // ID đại diện cho backend
    events: [
      {
        name: "route_accessed",
        params: {
          route: routePath,
          user_agent: userAgent,
          client_ip: clientIp
        }
      }
    ]
  };

  try {
    await axios.post(url, eventData);
    console.log(`Đã gửi sự kiện cho route ${routePath} đến GA`);
  } catch (error) {
    console.error(`Lỗi khi gửi sự kiện cho route ${routePath}:`, error.message);
  }
}

module.exports = { trackEvent };
