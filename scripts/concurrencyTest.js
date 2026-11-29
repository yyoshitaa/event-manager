// scripts/concurrencyTest.js
const http = require('http');

const WORKSHOP_ID = 'b0000000-0000-0000-0000-000000000001';
const TOTAL_CONCURRENT_REQUESTS = 20;
const PORT = process.env.PORT || 5001;

function makeHoldRequest(userId) {
  return new Promise((resolve) => {
    const data = JSON.stringify({
      userId: userId,
      seatCount: 1,
    });

    const options = {
      hostname: 'localhost',
      port: PORT,
      path: `/api/v1/workshops/${WORKSHOP_ID}/hold`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
      },
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          body: JSON.parse(body),
        });
      });
    });

    req.on('error', (err) => {
      resolve({ statusCode: 500, error: err.message });
    });

    req.write(data);
    req.end();
  });
}

async function runRaceConditionTest() {
  console.log(`🚀 Launching ${TOTAL_CONCURRENT_REQUESTS} parallel hold requests simultaneously...\n`);

  // Fire all requests in parallel
  const requests = [];
  for (let i = 1; i <= TOTAL_CONCURRENT_REQUESTS; i++) {
    const mockUserId = `a0000000-0000-0000-0000-000000000${i.toString().padStart(3, '0')}`;
    requests.push(makeHoldRequest(mockUserId));
  }

  const results = await Promise.all(requests);

  let successCount = 0;
  let rejectedCount = 0;

  results.forEach((res, index) => {
    if (res.statusCode === 201) {
      successCount++;
      console.log(`✅ Req #${index + 1}: SUCCESS (201) — Seat held!`);
    } else if (res.statusCode === 409) {
      rejectedCount++;
      console.log(`❌ Req #${index + 1}: REJECTED (409) — ${res.body.error}`);
    } else {
      console.log(`⚠️ Req #${index + 1}: FAILED (${res.statusCode})`, res.body);
    }
  });

  console.log('\n=================== TEST RESULTS ===================');
  console.log(`Total Requests Sent : ${TOTAL_CONCURRENT_REQUESTS}`);
  console.log(`Successful Holds    : ${successCount}`);
  console.log(`Rejected (Fully Booked) : ${rejectedCount}`);
  console.log('===================================================');

  if (successCount <= 2 && rejectedCount === TOTAL_CONCURRENT_REQUESTS - successCount) {
    console.log('✨ VERDICT: PASSED! Zero overselling observed. Concurrency lock held! 🎀');
  } else {
    console.log('🚨 VERDICT: FAILED! Overselling detected.');
  }
}

runRaceConditionTest();