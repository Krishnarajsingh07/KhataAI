/**
 * Day 9 — Natural-language response formatter.
 *
 * Turns a *verified* result object (produced by the secure tool layer) into a
 * deterministic Hindi / English / Hinglish reply plus summary cards and
 * clickable customer references. It never computes a figure — it only phrases
 * numbers that were already calculated by the Day 6/Day 8 services.
 */
const { INTENTS } = require('./nlu');

const pick = (lang, en, hi, hinglish) => (lang === 'hi' ? hi : lang === 'hinglish' ? hinglish : en);

const money = (n) => {
  const num = Number(n) || 0;
  return `₹${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(num)}`;
};

const percent = (n) => `${Number(n) || 0}%`;

const istDate = (value) => {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(value));
  } catch {
    return '—';
  }
};

const balanceWord = (balance, lang) => {
  const out = Number(balance) || 0;
  if (out === 0) {
    return {
      text: pick(
        lang,
        'a fully settled balance of ₹0',
        'पूरी तरह चुकता ₹0 बैलेंस',
        'poora clear ₹0 balance'
      ),
      status: 'settled',
    };
  }
  if (out < 0) {
    return {
      text: pick(
        lang,
        `an advance of ${money(Math.abs(out))}`,
        `${money(Math.abs(out))} का एडवांस`,
        `${money(Math.abs(out))} ka advance`
      ),
      status: 'advance',
    };
  }
  return { text: money(out), status: 'owes' };
};

const card = (label, value, tone = 'neutral') => ({ label, value, tone });

const customerRef = (c) =>
  c && c._id
    ? {
        _id: String(c._id),
        name: c.name,
        phone: c.phone || '',
        outstandingBalance: Number(c.outstandingBalance) || 0,
      }
    : null;

const customerRefs = (rows = []) => rows.map(customerRef).filter(Boolean);

const noDataMsg = (lang) =>
  pick(
    lang,
    "I don't have any financial data to work with yet. Add a customer and a few transactions, then ask me again.",
    'अभी कोई वित्तीय डेटा उपलब्ध नहीं है। पहले ग्राहक और लेन-देन जोड़ें, फिर पूछें।',
    'Abhi koi financial data nahi hai. Pehle customer aur transactions add karein, phir poochhein.'
  );

// ─── Per-intent formatting ──────────────────────────────────────────────────

function build(intent, payload = {}, ctx = {}) {
  const lang = ctx.language || 'en';

  switch (intent) {
    case INTENTS.GREETING:
      return {
        text: pick(
          lang,
          "Hello! I'm your KhataAI assistant. Ask me about a customer's balance, today's collection or your business insights.",
          'नमस्ते! मैं आपका KhataAI सहायक हूँ। किसी ग्राहक का बकाया, आज की कलेक्शन या बिज़नेस इनसाइट्स पूछें।',
          'Namaste! Main aapka KhataAI assistant hoon. Kisi customer ka balance, aaj ki collection ya business insights poochhein.'
        ),
        cards: [],
        customers: [],
      };

    case INTENTS.HELP:
      return {
        text: pick(
          lang,
          [
            'I can answer questions like:',
            '• Rahul ka balance kitna hai?',
            '• What is the total outstanding?',
            '• Aaj kitna payment mila?',
            '• Pichle 7 din ki collection kitni hai?',
            '• Sabse jyada udhar kis customer par hai?',
            '• Compare this month with last month.',
            '• Show me my business insights.',
          ].join('\n'),
          [
            'मैं इन सवालों के जवाब दे सकता हूँ:',
            '• राहुल का बैलेंस कितना है?',
            '• कुल बकाया कितना है?',
            '• आज कितना पेमेंट मिला?',
            '• पिछले 7 दिन की कलेक्शन कितनी है?',
            '• सबसे ज्यादा उधार किस ग्राहक पर है?',
            '• इस महीने की तुलना पिछले महीने से करें।',
            '• मेरे बिज़नेस इनसाइट्स दिखाएँ।',
          ].join('\n'),
          [
            'Main in sawaalon ka jawab de sakta hoon:',
            '• Rahul ka balance kitna hai?',
            '• Total outstanding kitna hai?',
            '• Aaj kitna payment mila?',
            '• Pichle 7 din ki collection kitni hai?',
            '• Sabse jyada udhar kis customer par hai?',
            '• Compare this month with last month.',
            '• Mere business insights dikhao.',
          ].join('\n')
        ),
        cards: [],
        customers: [],
      };

    case INTENTS.CUSTOMER_BALANCE: {
      const { customer, balance } = payload;
      if (!customer || !balance) return unknown(lang);
      const bw = balanceWord(balance.outstandingBalance, lang);
      const text =
        bw.status === 'owes'
          ? pick(
              lang,
              `${customer.name} has an outstanding balance of ${bw.text}.`,
              `${customer.name} पर ${bw.text} बकाया है।`,
              `${customer.name} par ${bw.text} udhar hai.`
            )
          : bw.status === 'settled'
          ? pick(
              lang,
              `${customer.name} has ${bw.text}.`,
              `${customer.name} का ${bw.text} है।`,
              `${customer.name} ka ${bw.text} hai.`
            )
          : pick(
              lang,
              `${customer.name} has ${bw.text}.`,
              `${customer.name} के पास ${bw.text} है।`,
              `${customer.name} ke paas ${bw.text} hai.`
            );

      return {
        text,
        cards: [
          card(pick(lang, 'Credit given', 'कुल उधार', 'Total udhar'), money(balance.totalCredit)),
          card(pick(lang, 'Payments received', 'प्राप्त भुगतान', 'Payments mili'), money(balance.totalPayments)),
          card(pick(lang, 'Outstanding', 'बकाया', 'Outstanding'), money(balance.outstandingBalance), bw.status === 'owes' ? 'warn' : 'good'),
        ],
        customers: [customerRef({ ...customer, outstandingBalance: balance.outstandingBalance })],
      };
    }

    case INTENTS.CUSTOMER_LAST_PAYMENT: {
      const { customer, lastPayment } = payload;
      if (!customer) return unknown(lang);

      if (!lastPayment) {
        return {
          text: pick(
            lang,
            `No payments have been recorded for ${customer.name} yet.`,
            `${customer.name} का कोई भुगतान अभी दर्ज नहीं है।`,
            `${customer.name} ka koi payment abhi record nahi hua hai.`
          ),
          cards: [
            card(pick(lang, 'Payments received', 'प्राप्त भुगतान', 'Payments mili'),
              lastPayment === null ? '—' : '₹0'),
          ],
          customers: [customerRef({ ...customer, outstandingBalance: payload.balance?.outstandingBalance || 0 })],
        };
      }

      return {
        text: pick(
          lang,
          `${customer.name}'s last payment was ${money(lastPayment.amount)} on ${istDate(lastPayment.transactionDate)}.`,
          `${customer.name} का पिछला भुगतान ${istDate(lastPayment.transactionDate)} को ${money(lastPayment.amount)} था।`,
          `${customer.name} ka last payment ${istDate(lastPayment.transactionDate)} ko ${money(lastPayment.amount)} tha.`
        ),
        cards: [
          card(pick(lang, 'Last payment', 'पिछला भुगतान', 'Last payment'), money(lastPayment.amount), 'good'),
          card(pick(lang, 'Date', 'तारीख', 'Date'), istDate(lastPayment.transactionDate)),
          card(pick(lang, 'Outstanding', 'बकाया', 'Outstanding'),
            money(payload.balance?.outstandingBalance || 0)),
        ],
        customers: [customerRef({ ...customer, outstandingBalance: payload.balance?.outstandingBalance || 0 })],
      };
    }

    case INTENTS.CUSTOMER_HISTORY: {
      const { customer, balance, transactions = [] } = payload;
      if (!customer || !balance) return unknown(lang);
      const last = transactions[0];
      const text = pick(
        lang,
        `${customer.name}: credit given ${money(balance.totalCredit)}, payments received ${money(
          balance.totalPayments
        )}, outstanding ${money(balance.outstandingBalance)}. ${transactions.length} recent transaction(s) shown.`,
        `${customer.name}: कुल उधार ${money(balance.totalCredit)}, भुगतान ${money(
          balance.totalPayments
        )}, बकाया ${money(balance.outstandingBalance)}। ${transactions.length} हालिया लेन-देन।`,
        `${customer.name}: total udhar ${money(balance.totalCredit)}, payments ${money(
          balance.totalPayments
        )}, outstanding ${money(balance.outstandingBalance)}. ${transactions.length} recent transaction(s).`
      );
      return {
        text,
        cards: [
          card(pick(lang, 'Credit given', 'कुल उधार', 'Total udhar'), money(balance.totalCredit)),
          card(pick(lang, 'Payments received', 'प्राप्त भुगतान', 'Payments mili'), money(balance.totalPayments)),
          card(pick(lang, 'Outstanding', 'बकाया', 'Outstanding'), money(balance.outstandingBalance), balance.outstandingBalance > 0 ? 'warn' : 'good'),
          ...(last
            ? [card(
                pick(lang, 'Last activity', 'अंतिम गतिविधि', 'Last activity'),
                `${istDate(last.transactionDate)} · ${last.type}`
              )]
            : []),
        ],
        customers: [customerRef({ ...customer, outstandingBalance: balance.outstandingBalance })],
      };
    }

    case INTENTS.TOTAL_CREDIT: {
      const { totalCredit } = payload;
      if (!payload.hasData) return { text: noDataMsg(lang), cards: [], customers: [] };
      return {
        text: pick(
          lang,
          `Total credit given across all customers is ${money(totalCredit)}.`,
          `सभी ग्राहकों को दिया गया कुल उधार ${money(totalCredit)} है।`,
          `Sabhi customers ko diya gaya total udhar ${money(totalCredit)} hai.`
        ),
        cards: [card(pick(lang, 'Total credit', 'कुल उधार', 'Total credit'), money(totalCredit))],
        customers: [],
      };
    }

    case INTENTS.TOTAL_PAYMENTS: {
      const { totalPayments } = payload;
      if (!payload.hasData) return { text: noDataMsg(lang), cards: [], customers: [] };
      return {
        text: pick(
          lang,
          `Total payments received across all customers is ${money(totalPayments)}.`,
          `सभी ग्राहकों से प्राप्त कुल भुगतान ${money(totalPayments)} है।`,
          `Sabhi customers se mili total payment ${money(totalPayments)} hai.`
        ),
        cards: [card(pick(lang, 'Total payments', 'कुल भुगतान', 'Total payments'), money(totalPayments))],
        customers: [],
      };
    }

    case INTENTS.TOTAL_OUTSTANDING: {
      const { totalOutstanding, customersWithOutstanding, totalCustomers } = payload;
      if (!payload.hasData) return { text: noDataMsg(lang), cards: [], customers: [] };
      return {
        text: pick(
          lang,
          `Your total outstanding is ${money(totalOutstanding)} across ${customersWithOutstanding} customer(s) (out of ${totalCustomers}).`,
          `आपका कुल बकाया ${money(totalOutstanding)} है, ${customersWithOutstanding} ग्राहकों में (कुल ${totalCustomers})।`,
          `Aapka total outstanding ${money(totalOutstanding)} hai, ${customersWithOutstanding} customer(s) par (kul ${totalCustomers}).`
        ),
        cards: [
          card(pick(lang, 'Total outstanding', 'कुल बकाया', 'Total outstanding'), money(totalOutstanding), 'warn'),
          card(pick(lang, 'Customers owing', 'बकाया ग्राहक', 'Customers owing'), customersWithOutstanding),
          card(pick(lang, 'Total customers', 'कुल ग्राहक', 'Total customers'), totalCustomers),
        ],
        customers: [],
      };
    }

    case INTENTS.TODAY_COLLECTION: {
      const { totalCollected, paymentCount } = payload;
      if (!payload.hasData) return { text: noDataMsg(lang), cards: [], customers: [] };
      return {
        text: pick(
          lang,
          `Today's collection is ${money(totalCollected)} from ${paymentCount} payment(s).`,
          `आज की कलेक्शन ${money(totalCollected)} है, ${paymentCount} भुगतान से।`,
          `Aaj ki collection ${money(totalCollected)} hai, ${paymentCount} payment(s) se.`
        ),
        cards: [
          card(pick(lang, "Today's collection", 'आज की कलेक्शन', 'Aaj ki collection'), money(totalCollected), 'good'),
          card(pick(lang, 'Payments', 'भुगतान', 'Payments'), paymentCount),
        ],
        customers: [],
      };
    }

    case INTENTS.LAST7_COLLECTION: {
      const { totalCollected, paymentCount } = payload;
      if (!payload.hasData) return { text: noDataMsg(lang), cards: [], customers: [] };
      return {
        text: pick(
          lang,
          `Collection over the last 7 days is ${money(totalCollected)} from ${paymentCount} payment(s).`,
          `पिछले 7 दिनों की कलेक्शन ${money(totalCollected)} है, ${paymentCount} भुगतान से।`,
          `Pichle 7 din ki collection ${money(totalCollected)} hai, ${paymentCount} payment(s) se.`
        ),
        cards: [
          card(pick(lang, 'Last 7 days collection', 'पिछले 7 दिन की कलेक्शन', 'Last 7 days collection'), money(totalCollected), 'good'),
          card(pick(lang, 'Payments', 'भुगतान', 'Payments'), paymentCount),
        ],
        customers: [],
      };
    }

    case INTENTS.MONTHLY_COLLECTION: {
      const { totalCollected, creditGiven, pendingAmount, collectionPercentage } = payload;
      if (!payload.hasData) return { text: noDataMsg(lang), cards: [], customers: [] };
      return {
        text: pick(
          lang,
          `This month's collection is ${money(totalCollected)} against ${money(creditGiven)} credit given (${percent(
            collectionPercentage
          )} collection rate).`,
          `इस महीने की कलेक्शन ${money(totalCollected)} है, ${money(creditGiven)} उधार के मुकाबले (${percent(
            collectionPercentage
          )} कलेक्शन रेट)।`,
          `Is mahine ki collection ${money(totalCollected)} hai, ${money(creditGiven)} udhar ke against (${percent(
            collectionPercentage
          )} collection rate).`
        ),
        cards: [
          card(pick(lang, 'Collected', 'कलेक्शन', 'Collected'), money(totalCollected), 'good'),
          card(pick(lang, 'Credit given', 'कुल उधार', 'Credit given'), money(creditGiven)),
          card(pick(lang, 'Pending', 'बकाया', 'Pending'), money(pendingAmount), 'warn'),
        ],
        customers: [],
      };
    }

    case INTENTS.MONTHLY_CREDIT: {
      const { creditGiven } = payload;
      if (!payload.hasData) return { text: noDataMsg(lang), cards: [], customers: [] };
      return {
        text: pick(
          lang,
          `This month you have given credit of ${money(creditGiven)}.`,
          `इस महीने आपने ${money(creditGiven)} का उधार दिया है।`,
          `Is mahine aapne ${money(creditGiven)} ka udhar diya hai.`
        ),
        cards: [card(pick(lang, 'Credit given (this month)', 'इस महीने का उधार', 'Credit this month'), money(creditGiven))],
        customers: [],
      };
    }

    case INTENTS.COLLECTION_PERCENTAGE: {
      const { collectionPercentage, totalCollected, creditGiven } = payload;
      if (!payload.hasData) return { text: noDataMsg(lang), cards: [], customers: [] };
      return {
        text: pick(
          lang,
          `This month's collection rate is ${percent(collectionPercentage)} — you collected ${money(
            totalCollected
          )} against ${money(creditGiven)} credit given.`,
          `इस महीने की कलेक्शन दर ${percent(collectionPercentage)} है — ${money(creditGiven)} उधार के मुकाबले ${money(
            totalCollected
          )} प्राप्त हुआ।`,
          `Is mahine ka collection rate ${percent(collectionPercentage)} hai — ${money(creditGiven)} udhar ke against ${money(
            totalCollected
          )} mila.`
        ),
        cards: [
          card(pick(lang, 'Collection rate', 'कलेक्शन दर', 'Collection rate'), percent(collectionPercentage), 'good'),
          card(pick(lang, 'Collected', 'कलेक्शन', 'Collected'), money(totalCollected)),
          card(pick(lang, 'Credit given', 'कुल उधार', 'Credit given'), money(creditGiven)),
        ],
        customers: [],
      };
    }

    case INTENTS.HIGHEST_OUTSTANDING: {
      const { highest, counts } = payload;
      if (!highest) {
        return {
          text: pick(
            lang,
            'No customer currently has an outstanding balance.',
            'अभी किसी ग्राहक का बकाया नहीं है।',
            'Abhi kisi customer ka outstanding nahi hai.'
          ),
          cards: [],
          customers: [],
        };
      }
      return {
        text: pick(
          lang,
          `${highest.name} has the highest outstanding balance of ${money(highest.outstandingBalance)}.`,
          `सबसे ज्यादा बकाया ${highest.name} पर ${money(highest.outstandingBalance)} है।`,
          `Sabse jyada udhar ${highest.name} par ${money(highest.outstandingBalance)} hai.`
        ),
        cards: [
          card(pick(lang, 'Highest outstanding', 'सबसे ज्यादा बकाया', 'Highest outstanding'), money(highest.outstandingBalance), 'warn'),
          card(pick(lang, 'Customers owing', 'बकाया ग्राहक', 'Customers owing'), counts?.withOutstanding ?? 0),
        ],
        customers: [customerRef(highest)],
      };
    }

    case INTENTS.ZERO_BALANCE: {
      const { count, customers = [] } = payload;
      return {
        text: pick(
          lang,
          `${count} customer(s) have a zero (fully settled) balance.`,
          `${count} ग्राहकों का बैलेंस शून्य (पूरी तरह चुकता) है।`,
          `${count} customer(s) ka balance zero (poora clear) hai.`
        ),
        cards: [card(pick(lang, 'Zero-balance customers', 'शून्य बैलेंस ग्राहक', 'Zero balance customers'), count, 'good')],
        customers: customerRefs(customers),
      };
    }

    case INTENTS.PENDING_PAYMENTS: {
      const { count, totalPending, customers = [] } = payload;
      if (!payload.hasData) return { text: noDataMsg(lang), cards: [], customers: [] };
      return {
        text: pick(
          lang,
          `Pending amount is ${money(totalPending)} across ${count} customer(s).`,
          `बकाया राशि ${money(totalPending)} है, ${count} ग्राहकों में।`,
          `Pending amount ${money(totalPending)} hai, ${count} customer(s) par.`
        ),
        cards: [
          card(pick(lang, 'Pending amount', 'बकाया राशि', 'Pending amount'), money(totalPending), 'warn'),
          card(pick(lang, 'Customers', 'ग्राहक', 'Customers'), count),
        ],
        customers: customerRefs(customers.slice(0, 8)),
      };
    }

    case INTENTS.PERIOD_COMPARISON: {
      const { current, previous, paymentsChange } = payload;
      if (!payload.hasData) return { text: noDataMsg(lang), cards: [], customers: [] };

      let sentence;
      if (!paymentsChange.available) {
        sentence = pick(
          lang,
          `This month's collection is ${money(current.payments)} (${current.label}). There is no collection recorded for ${previous.label} to compare against.`,
          `इस महीने की कलेक्शन ${money(current.payments)} है (${current.label})। ${previous.label} में कोई कलेक्शन दर्ज नहीं है, इसलिए तुलना संभव नहीं।`,
          `Is mahine ki collection ${money(current.payments)} hai (${current.label}). ${previous.label} me koi collection record nahi hai, isliye compare nahi kar sakte.`
        );
      } else {
        const dirEn = paymentsChange.direction === 'up' ? 'increased' : paymentsChange.direction === 'down' ? 'decreased' : 'stayed flat';
        const dirHi = paymentsChange.direction === 'up' ? 'बढ़ी' : paymentsChange.direction === 'down' ? 'घटी' : 'समान रही';
        const dirHin = paymentsChange.direction === 'up' ? 'badhi' : paymentsChange.direction === 'down' ? 'ghati' : 'same rahi';
        sentence = pick(
          lang,
          `Compared with ${previous.label} (${money(previous.payments)}), this month's collection of ${money(
            current.payments
          )} has ${dirEn} by ${Math.abs(paymentsChange.changePct)}%.`,
          `${previous.label} (${money(previous.payments)}) की तुलना में इस महीने की कलेक्शन ${money(
            current.payments
          )} है, जो ${Math.abs(paymentsChange.changePct)}% ${dirHi}।`,
          `${previous.label} (${money(previous.payments)}) ke mukable is mahine ki collection ${money(
            current.payments
          )} hai, jo ${Math.abs(paymentsChange.changePct)}% ${dirHin}.`
        );
      }

      return {
        text: sentence,
        cards: [
          card(`${current.label}`, money(current.payments), paymentsChange.direction === 'down' ? 'warn' : 'good'),
          card(`${previous.label}`, money(previous.payments)),
          card(
            pick(lang, 'Change', 'बदलाव', 'Change'),
            paymentsChange.available ? `${paymentsChange.changePct > 0 ? '+' : ''}${paymentsChange.changePct}%` : '—',
            paymentsChange.direction === 'down' ? 'warn' : 'good'
          ),
        ],
        customers: [],
      };
    }

    case INTENTS.INSIGHTS: {
      const { insights = [], hasData } = payload;
      if (!hasData || insights.length === 0) {
        return {
          text: pick(
            lang,
            "I don't have enough financial data yet to generate reliable insights. Add a few transactions first.",
            'अभी भरोसेमंद इनसाइट्स के लिए पर्याप्त डेटा नहीं है। पहले कुछ लेन-देन जोड़ें।',
            'Abhi reliable insights ke liye enough data nahi hai. Pehle kuch transactions add karein.'
          ),
          cards: [],
          customers: [],
        };
      }
      const lines = insights.map((i) => `• ${i.title}: ${i.detail}`);
      const header = pick(lang, 'Here are your business insights:', 'आपके बिज़नेस इनसाइट्स:', 'Aapke business insights:');
      return {
        text: `${header}\n${lines.join('\n')}`,
        cards: [],
        customers: [],
      };
    }

    case INTENTS.AMBIGUOUS_CUSTOMER: {
      const { query, candidates = [] } = payload;
      const names = candidates.map((c) => c.name).join(', ');
      return {
        text: pick(
          lang,
          `I found more than one customer matching “${query}”: ${names}. Could you be more specific?`,
          `“${query}” से मेल खाते कई ग्राहक मिले: ${names}. कृपया और स्पष्ट बताएं।`,
          `“${query}” se ek se zyada customer mile: ${names}. Thoda aur specific bataiye.`
        ),
        cards: [],
        customers: customerRefs(candidates),
      };
    }

    default:
      return unknown(lang);
  }
}

function unknown(lang) {
  return {
    text: pick(
      lang,
      "Sorry, I couldn't understand that. Please rephrase, for example: “Rahul ka balance kitna hai?” or “Aaj kitna payment mila?”",
      'क्षमा करें, मैं समझ नहीं पाया। कृपया दोबारा लिखें, जैसे: “राहुल का बैलेंस कितना है?” या “आज कितना पेमेंट मिला?”',
      'Sorry, main samajh nahi paya. Please dobara likhein, jaise: “Rahul ka balance kitna hai?” ya “Aaj kitna payment mila?”'
    ),
    cards: [],
    customers: [],
  };
}

module.exports = { build, unknown, money, percent, istDate };
