import type { Language } from '../types/admissions';

export const TRANSLATIONS: Record<
  Language,
  {
    nav: {
      universities: string;
      programs: string;
      checklist: string;
      visaGuide: string;
      faq: string;
      cta: string;
    };
    hero: {
      kicker: string;
      headline: string;
      subheadline: string;
      primaryCta: string;
      secondaryCta: string;
      khulnaNote: string;
      stats: { value: string; label: string }[];
    };
    form: {
      title: string;
      subtitle: string;
      steps: [string, string, string];
      fullName: string;
      fullNamePlaceholder: string;
      whatsapp: string;
      whatsappPlaceholder: string;
      intake: string;
      counselingMode: string;
      khulnaOption: string;
      onlineOption: string;
      degreeLevel: string;
      gpaScaleLabel: string;
      gpaScale5: string;
      gpaScale4: string;
      gpaLabel: string;
      englishLabel: string;
      budgetLabel: string;
      fieldLabel: string;
      emailLabel: string;
      nextBtn: string;
      backBtn: string;
      submitBtn: string;
      submittingBtn: string;
      resultHeading: string;
      scoreLabel: string;
      stageLabel: string;
      statusLabel: string;
      matchedUnisLabel: string;
      whatsappCta: string;
      resetBtn: string;
      validationError: string;
    };
    universities: {
      sectionKicker: string;
      sectionTitle: string;
      sectionSubtitle: string;
      allCities: string;
      allLevels: string;
      tuitionLabel: string;
      moiAccepted: string;
      ieltsRequired: string;
      viewDetails: string;
      applyThis: string;
      intakesLabel: string;
      minEntryLabel: string;
      programsHeading: string;
      highlightsHeading: string;
      closeBtn: string;
    };
    programs: {
      kicker: string;
      title: string;
      subtitle: string;
      items: { title: string; unis: string; duration: string; tuition: string; fieldKey: string }[];
      ctaLabel: string;
    };
    process: {
      kicker: string;
      title: string;
      subtitle: string;
      whyTitle: string;
      whyPoints: { title: string; desc: string }[];
      stepsTitle: string;
      steps: { num: string; title: string; desc: string }[];
    };
    checklist: {
      kicker: string;
      title: string;
      subtitle: string;
      progressLabel: string;
      officeBannerTitle: string;
      officeBannerDesc: string;
      items: { id: string; title: string; requiredFor: string; note: string }[];
    };
    visaAndStories: {
      visaKicker: string;
      visaTitle: string;
      visaCards: { category: string; title: string; readTime: string; summary: string }[];
      storiesKicker: string;
      storiesTitle: string;
      stories: { name: string; origin: string; outcome: string; quote: string }[];
    };
    faq: {
      kicker: string;
      title: string;
      items: { q: string; a: string }[];
    };
    backendBanner: {
      kicker: string;
      title: string;
      desc: string;
      openPipelineBtn: string;
      openGuideBtn: string;
    };
    footer: {
      tagline: string;
      khulnaAddress: string;
      dhakaSupport: string;
      whatsappDirect: string;
      backendLink: string;
      copyright: string;
    };
    chat: {
      title: string;
      subtitle: string;
      welcome: string;
      placeholder: string;
      send: string;
      starter1: string;
      starter2: string;
      syncedNotice: string;
      slotsLabel: string;
    };
  }
> = {
  en: {
    nav: {
      universities: 'Universities',
      programs: 'Programs',
      checklist: 'Checklist',
      visaGuide: 'Visa Guide',
      faq: 'FAQ',
      cta: 'Check Eligibility',
    },
    hero: {
      kicker: 'Official Malaysia Admissions Partner · Bangladesh & International',
      headline: 'Your Gateway to Top Malaysian Universities',
      subheadline:
        'Verify your SSC, HSC, or Bachelor eligibility in 30 seconds, compare up to 50% merit scholarships, and complete your EMGS student visa with direct counseling in Khulna or online via WhatsApp.',
      primaryCta: 'Explore Partner Universities',
      secondaryCta: 'Open Pipeline & Backend Guide',
      khulnaNote: 'Direct Khulna Office Counseling & Online WhatsApp Support · Zero File-Opening Fee',
      stats: [
        { value: '500+', label: 'Students Placed in Malaysia' },
        { value: '7+', label: 'QS-Ranked Partner Campuses' },
        { value: '98%', label: 'EMGS eVAL Approval Rate' },
        { value: '4–6 Wks', label: 'Average Visa Turnaround' },
      ],
    },
    form: {
      title: 'Check Your Eligibility in 30 Seconds',
      subtitle: 'Instant Malaysian university matching & deterministic readiness score',
      steps: ['Contact & Mode', 'Academics (GPA)', 'Budget & Field'],
      fullName: 'Full Name',
      fullNamePlaceholder: 'e.g. Tanvir Ahmed',
      whatsapp: 'WhatsApp Number',
      whatsappPlaceholder: '+88017...',
      intake: 'Target Intake',
      counselingMode: 'Preferred Counseling Mode',
      khulnaOption: 'Khulna Office Visit',
      onlineOption: 'Online WhatsApp Consultation',
      degreeLevel: 'Target Degree Level',
      gpaScaleLabel: 'Grading Scale',
      gpaScale5: 'SSC / HSC GPA (Out of 5.0)',
      gpaScale4: 'Bachelor / Master CGPA (Out of 4.0)',
      gpaLabel: 'Your Last GPA / CGPA',
      englishLabel: 'English Test / MOI Status',
      budgetLabel: 'Annual Tuition Budget (USD)',
      fieldLabel: 'Preferred Study Field',
      emailLabel: 'Email Address (Optional)',
      nextBtn: 'Continue',
      backBtn: 'Back',
      submitBtn: 'Get Instant Eligibility Score',
      submittingBtn: 'Calculating & Syncing...',
      resultHeading: 'Your Malaysia Eligibility Report',
      scoreLabel: 'Readiness Score',
      stageLabel: 'Pipeline Stage',
      statusLabel: 'Status',
      matchedUnisLabel: 'Top Recommended Malaysian Universities',
      whatsappCta: 'Send Eligibility to Counselor on WhatsApp',
      resetBtn: 'Check Another Profile',
      validationError: 'Please enter a valid full name, WhatsApp number, and GPA within scale.',
    },
    universities: {
      sectionKicker: 'Partner Institutions',
      sectionTitle: 'Top Malaysian Universities Accepting Bangladeshi Students',
      sectionSubtitle: 'Filter by campus city or degree level to inspect tuition ranges, entry GPA, and scholarship tiers.',
      allCities: 'All Cities',
      allLevels: 'All Study Levels',
      tuitionLabel: 'Annual Tuition',
      moiAccepted: 'MOI Accepted',
      ieltsRequired: 'IELTS Required',
      viewDetails: 'View Programs & Entry',
      applyThis: 'Check Eligibility for This University',
      intakesLabel: 'Major Intakes',
      minEntryLabel: 'Minimum Entry',
      programsHeading: 'Popular Degree Programs',
      highlightsHeading: 'Key Advantages for Bangladeshi Applicants',
      closeBtn: 'Close',
    },
    programs: {
      kicker: 'Academic Pathways',
      title: 'High-Demand Degrees in Kuala Lumpur & Bandar Sunway',
      subtitle: 'UK and Australian dual-award curricula at a fraction of Western tuition and living costs.',
      items: [
        {
          title: 'Computer Science, AI & Cyber Security',
          unis: 'APU · UTM · Taylor’s · MSU',
          duration: '3 Years (Bachelor) · 1.5 Years (Master)',
          tuition: '$4,200 – $7,200 / yr',
          fieldKey: 'Computer Science & AI',
        },
        {
          title: 'Business, Finance & Digital MBA',
          unis: 'Sunway · Taylor’s · UCSI · MSU',
          duration: '3 Years (BBA) · 1 Year (MBA)',
          tuition: '$4,500 – $8,800 / yr',
          fieldKey: 'Business & MBA',
        },
        {
          title: 'Electrical, Civil & Mechanical Engineering',
          unis: 'Monash Malaysia · UTM · UCSI',
          duration: '4 Years (BEng Hons)',
          tuition: '$3,800 – $11,500 / yr',
          fieldKey: 'Engineering',
        },
        {
          title: 'Hospitality, Tourism & Culinary Arts',
          unis: 'Taylor’s (#17 QS World) · MSU',
          duration: '3 Years + Paid Industry Internship',
          tuition: '$4,500 – $8,500 / yr',
          fieldKey: 'Hospitality & Tourism',
        },
      ],
      ctaLabel: 'Check Eligibility',
    },
    process: {
      kicker: 'Why Malaysia & How We Work',
      title: 'A Clear 4-Step Pathway From Bangladesh to Kuala Lumpur',
      subtitle: 'Transparent counseling with zero hidden agency charges—from first transcript check to KLIA airport arrival.',
      whyTitle: 'Why Bangladeshi Families Choose Malaysia',
      whyPoints: [
        {
          title: '60% Lower Total Cost',
          desc: 'Annual tuition from $3,500 USD and comfortable Kuala Lumpur student living under $320/month.',
        },
        {
          title: 'UK & Australian Dual Degrees',
          desc: 'Graduate with degrees awarded directly with Monash Australia, Lancaster UK, or De Montfort UK.',
        },
        {
          title: 'Fast Digital EMGS Visa',
          desc: 'Electronic eVAL approval in 4–6 weeks without complex Western embassy interview queues.',
        },
        {
          title: 'Halal & Safe Environment',
          desc: 'Welcoming Muslim-friendly culture just a 3.5-hour direct flight from Dhaka.',
        },
      ],
      stepsTitle: '4-Step Admissions Timeline',
      steps: [
        {
          num: '01',
          title: 'Free Eligibility & Scholarship Match',
          desc: 'Meet us at our Khulna office or on WhatsApp to shortlist universities matching your SSC/HSC GPA and USD budget.',
        },
        {
          num: '02',
          title: 'LOE / Offer Letter Issuance',
          desc: 'We verify your transcripts and submit directly to university admissions, securing your Offer Letter in 3–7 days.',
        },
        {
          num: '03',
          title: 'EMGS Visa & SEV Processing',
          desc: 'Complete medical screening and EMGS eVAL approval, followed by Single Entry Visa (SEV) endorsement in Dhaka.',
        },
        {
          num: '04',
          title: 'Flight Booking & Fly to MY',
          desc: 'Finalize pre-departure briefing, student hostel placement, and KLIA airport pickup in Malaysia.',
        },
      ],
    },
    checklist: {
      kicker: 'Application Readiness',
      title: 'Malaysia Student Application Document Checklist',
      subtitle: 'Tick off the documents you already have ready before visiting our Khulna office or starting your online file.',
      progressLabel: 'Documents Ready',
      officeBannerTitle: 'Bring These to Khulna Office or Send PDF Scans on WhatsApp',
      officeBannerDesc: 'Our counselors verify every scan before EMGS submission so your eVAL is never delayed for missing pages.',
      items: [
        {
          id: 'passport',
          title: 'Valid Machine-Readable / E-Passport',
          requiredFor: 'All Applicants · Minimum 18 months validity',
          note: 'Clear color scan of bio-data page plus all stamped/visa pages.',
        },
        {
          id: 'transcripts',
          title: 'SSC & HSC Academic Transcripts & Certificates',
          requiredFor: 'Foundation / Diploma / Bachelor · (Plus Bachelor for Master)',
          note: 'Original marksheets and board certificates; attested copies prepared after Offer Letter.',
        },
        {
          id: 'english',
          title: 'IELTS Score Report or MOI Certificate',
          requiredFor: 'English Proficiency Proof',
          note: 'Medium of Instruction (MOI) letter accepted by APU, UCSI, MSU, and UTM for eligible programs.',
        },
        {
          id: 'photo',
          title: 'Passport-Size Studio Photographs',
          requiredFor: 'EMGS eVAL & University Portal',
          note: 'White background (35mm x 50mm) soft copy meeting EMGS digital guidelines.',
        },
        {
          id: 'medical',
          title: 'EMGS Health Declaration & Pre-Arrival Medical',
          requiredFor: 'Visa Submission Stage',
          note: 'Completed at EMGS-approved medical clinics in Bangladesh after Offer Letter release.',
        },
      ],
    },
    visaAndStories: {
      visaKicker: 'EMGS & Admissions Intelligence',
      visaTitle: 'Essential Malaysia Visa & Scholarship Guides',
      visaCards: [
        {
          category: 'EMGS Visa Guide',
          title: 'Step-by-Step EMGS eVAL & Single Entry Visa (SEV) Timeline',
          readTime: '4 min guide',
          summary: 'Understand the 35% to 80% eVAL tracker milestones, medical clearance in Dhaka/Khulna, and VFS SEV submission.',
        },
        {
          category: 'MOI vs IELTS',
          title: 'How to Apply to Malaysian Universities Without IELTS Using MOI',
          readTime: '3 min guide',
          summary: 'Learn which partner faculties accept a Medium of Instruction letter or internal English placement test.',
        },
        {
          category: 'Tuition & Living',
          title: 'Realistic Monthly Budget in Kuala Lumpur & Shah Alam (USD)',
          readTime: '5 min guide',
          summary: 'Compare shared student apartments, campus shuttles, halal meals, and part-time semester break work rules.',
        },
      ],
      storiesKicker: 'Verified Outcomes',
      storiesTitle: 'Bangladeshi Students Who Flew to Malaysia With 4U Education',
      stories: [
        {
          name: 'Tanvir Ahmed',
          origin: 'Khulna · BSc Computer Science (AI) at APU',
          outcome: 'HSC GPA 4.83 · 25% Merit Waiver · Fly to MY Completed',
          quote: 'I visited the Khulna office with my HSC marksheet and received my APU Offer Letter in 5 days. My EMGS eVAL and SEV came through without a single query.',
        },
        {
          name: 'Sadia Afrin',
          origin: 'Dhaka · MBA Digital Leadership at Taylor’s',
          outcome: 'CGPA 3.45 · Online WhatsApp Counseling · SEV Approved',
          quote: 'Every stage from file submission to LOE and visa tracking was shared clearly on WhatsApp. Zero hidden fees and prompt guidance for my family.',
        },
      ],
    },
    faq: {
      kicker: 'Common Questions',
      title: 'Frequently Asked Questions',
      items: [
        {
          q: 'Can I apply to Malaysian universities with my Bangladesh HSC GPA (scale 5.0)?',
          a: 'Yes. All partner Malaysian universities recognize Bangladesh SSC and HSC results. Generally, GPA 3.3+ out of 5.0 qualifies for Foundation or Diploma, and GPA 3.5–4.4+ qualifies for direct Bachelor entry depending on the university.',
        },
        {
          q: 'Do you offer both Khulna in-person counseling and online support?',
          a: 'Yes! Students in Khulna can book an in-person Khulna Office Visit, while applicants anywhere in Bangladesh can complete their entire file evaluation, offer letter, and EMGS visa through Online WhatsApp Consultation.',
        },
        {
          q: 'Can I apply without IELTS?',
          a: 'Yes, universities such as APU, UCSI, MSU, and UTM accept a Medium of Instruction (MOI) certificate or allow you to take an English placement assessment upon arrival for eligible degrees.',
        },
        {
          q: 'How much annual tuition budget in USD do I need?',
          a: 'Public universities like UTM start around $3,500–$5,000 USD per year. Leading private universities like MSU, UCSI, and APU range from $4,200–$7,200 USD per year before merit scholarships.',
        },
      ],
    },
    backendBanner: {
      kicker: 'For 4U Education Team & Developers',
      title: 'Test the 7-Stage Admissions Pipeline & Connect Supabase or Firebase',
      desc: 'Inspect live leads captured by the eligibility form and AI assistant, move students through all 7 lead_stage steps and 4 lead_status states, and copy ready-to-deploy SQL, Firestore rules, and Google Sheets webhooks.',
      openPipelineBtn: 'Open Admissions Pipeline Tracker',
      openGuideBtn: 'View Supabase & Firebase Guide',
    },
    footer: {
      tagline: 'Your Gateway to Top Malaysian Universities · Official Student Placement & EMGS Guidance',
      khulnaAddress: 'Khulna Counseling Desk · In-Person & Online Support Across Bangladesh',
      dhakaSupport: 'Kuala Lumpur Student Arrival & Accommodation Support',
      whatsappDirect: 'Chat on WhatsApp',
      backendLink: 'Backend & API Connection Guide',
      copyright: '© 2026 4U Education. All rights reserved.',
    },
    chat: {
      title: '4U AI Admissions Assistant',
      subtitle: 'Malaysia Universities · EN & বাংলা',
      welcome:
        'Hello! Share your SSC/HSC GPA (or CGPA), annual USD tuition budget, and preferred subject—I will recommend the best Malaysian universities and check your eligibility right away.',
      placeholder: 'e.g. HSC GPA 4.4, budget $6,000 USD, want CS...',
      send: 'Send',
      starter1: 'HSC GPA 4.5, budget $6,000 USD, want CS in Malaysia',
      starter2: 'এইচএসসি জিপিএ ৪.৪, বাজেট ৫,৫০০ ডলার, আইইএলটিএস ছাড়া আবেদন করা যাবে?',
      syncedNotice: 'Profile synced to New Application pipeline',
      slotsLabel: 'Extracted Profile',
    },
  },
  bn: {
    nav: {
      universities: 'বিশ্ববিদ্যালয়',
      programs: 'প্রোগ্রামসমূহ',
      checklist: 'ডকুমেন্ট তালিকা',
      visaGuide: 'ভিসা গাইড',
      faq: 'প্রশ্নোত্তর',
      cta: 'যোগ্যতা যাচাই করুন',
    },
    hero: {
      kicker: 'বাংলাদেশ থেকে মালয়েশিয়া উচ্চশিক্ষার বিশ্বস্ত ভর্তি সহযোগী',
      headline: 'মালয়েশিয়ার শীর্ষ বিশ্ববিদ্যালয়ে আপনার ভর্তির বিশ্বস্ত মাধ্যম',
      subheadline:
        'মাত্র ৩০ সেকেন্ডে আপনার এসএসসি, এইচএসসি বা ব্যাচেলর যোগ্যতা যাচাই করুন, সর্বোচ্চ ৫০% পর্যন্ত স্কলারশিপ তুলনা করুন এবং খুলনা অফিস বা অনলাইন হোয়াটসঅ্যাপের মাধ্যমে EMGS ভিসা প্রক্রিয়া সম্পন্ন করুন।',
      primaryCta: 'পার্টনার বিশ্ববিদ্যালয় দেখুন',
      secondaryCta: 'পাইপলাইন ও ব্যাকএন্ড গাইড দেখুন',
      khulnaNote: 'খুলনা অফিসে সরাসরি অথবা অনলাইনে হোয়াটসঅ্যাপ কাউন্সেলিং · কোনো ফাইল ওপেনিং ফি নেই',
      stats: [
        { value: '৫০০+', label: 'মালয়েশিয়ায় ভর্তি শিক্ষার্থী' },
        { value: '৭+', label: 'QS র‍্যাঙ্কড পার্টনার ক্যাম্পাস' },
        { value: '৯৮%', label: 'EMGS eVAL ভিসা সাফল্য' },
        { value: '৪–৬ সপ্তাহ', label: 'গড় ভিসা প্রসেসিং সময়' },
      ],
    },
    form: {
      title: '৩০ সেকেন্ডে ভর্তি যোগ্যতা যাচাই করুন',
      subtitle: 'তাৎক্ষণিক মালয়েশিয়ান বিশ্ববিদ্যালয় ম্যাচিং ও যোগ্যতা স্কোর',
      steps: ['যোগাযোগ ও মাধ্যম', 'একাডেমিক (GPA)', 'বাজেট ও বিষয়'],
      fullName: 'পূর্ণ নাম',
      fullNamePlaceholder: 'যেমন: তানভীর আহমেদ',
      whatsapp: 'হোয়াটসঅ্যাপ নম্বর',
      whatsappPlaceholder: '+88017...',
      intake: 'পছন্দের ইনটেক',
      counselingMode: 'কাউন্সেলিং মাধ্যম নির্বাচন করুন',
      khulnaOption: 'খুলনা অফিসে সরাসরি সাক্ষাৎ',
      onlineOption: 'অনলাইন হোয়াটসঅ্যাপ কাউন্সেলিং',
      degreeLevel: 'ডিগ্রির স্তর',
      gpaScaleLabel: 'গ্রেডিং স্কেল',
      gpaScale5: 'SSC / HSC জিপিএ (৫.০ স্কেল)',
      gpaScale4: 'ব্যাচেলর / মাস্টার্স সিজিপিএ (৪.০ স্কেল)',
      gpaLabel: 'আপনার সর্বশেষ GPA / CGPA',
      englishLabel: 'ইংরেজি দক্ষতা / MOI অবস্থা',
      budgetLabel: 'বার্ষিক টিউশন বাজেট (USD)',
      fieldLabel: 'পছন্দের অধ্যয়নের বিষয়',
      emailLabel: 'ইমেইল (ঐচ্ছিক)',
      nextBtn: 'পরবর্তী ধাপ',
      backBtn: 'পেছনে যান',
      submitBtn: 'যোগ্যতা ও স্কোর দেখুন',
      submittingBtn: 'যাচাই ও সিঙ্ক হচ্ছে...',
      resultHeading: 'আপনার মালয়েশিয়া ভর্তি যোগ্যতা রিপোর্ট',
      scoreLabel: 'যোগ্যতা স্কোর',
      stageLabel: 'পাইপলাইন ধাপ',
      statusLabel: 'স্ট্যাটাস',
      matchedUnisLabel: 'আপনার জন্য উপযুক্ত শীর্ষ মালয়েশিয়ান বিশ্ববিদ্যালয়',
      whatsappCta: 'হোয়াটসঅ্যাপে কাউন্সেলরের সাথে ফলাফল শেয়ার করুন',
      resetBtn: 'নতুন তথ্য দিয়ে যাচাই করুন',
      validationError: 'অনুগ্রহ করে সঠিক নাম, হোয়াটসঅ্যাপ নম্বর এবং স্কেল অনুযায়ী GPA লিখুন।',
    },
    universities: {
      sectionKicker: 'পার্টনার বিশ্ববিদ্যালয়সমূহ',
      sectionTitle: 'বাংলাদেশি শিক্ষার্থীদের জন্য মালয়েশিয়ার সেরা বিশ্ববিদ্যালয়',
      sectionSubtitle: 'শহর বা ডিগ্রির স্তর অনুযায়ী টিউশন ফি, ন্যূনতম GPA এবং স্কলারশিপ সুবিধা ফিল্টার করুন।',
      allCities: 'সকল শহর',
      allLevels: 'সকল ডিগ্রি',
      tuitionLabel: 'বার্ষিক টিউশন ফি',
      moiAccepted: 'MOI গ্রহণযোগ্য',
      ieltsRequired: 'IELTS প্রয়োজন',
      viewDetails: 'প্রোগ্রাম ও শর্ত দেখুন',
      applyThis: 'এই বিশ্ববিদ্যালয়ে যোগ্যতা যাচাই করুন',
      intakesLabel: 'প্রধান ইনটেক',
      minEntryLabel: 'ন্যূনতম যোগ্যতা',
      programsHeading: 'জনপ্রিয় ডিগ্রি প্রোগ্রাম',
      highlightsHeading: 'বাংলাদেশি শিক্ষার্থীদের জন্য বিশেষ সুবিধা',
      closeBtn: 'বন্ধ করুন',
    },
    programs: {
      kicker: 'একাডেমিক প্রোগ্রাম',
      title: 'কুয়ালালামপুর ও সানওয়েতে চাহিদাসম্পন্ন ডিগ্রিসমূহ',
      subtitle: 'ইউরোপ বা অস্ট্রেলিয়ার তুলনায় অনেক কম খরচে আন্তর্জাতিক মানের ব্রিটিশ ও অস্ট্রেলিয়ান ডুয়াল ডিগ্রি।',
      items: [
        {
          title: 'কম্পিউটার সায়েন্স, AI ও সাইবার সিকিউরিটি',
          unis: 'APU · UTM · Taylor’s · MSU',
          duration: '৩ বছর (ব্যাচেলর) · ১.৫ বছর (মাস্টার্স)',
          tuition: '$৪,২০০ – $৭,২০০ / বছর',
          fieldKey: 'Computer Science & AI',
        },
        {
          title: 'বিজনেস, ফাইন্যান্স ও ডিজিটাল MBA',
          unis: 'Sunway · Taylor’s · UCSI · MSU',
          duration: '৩ বছর (BBA) · ১ বছর (MBA)',
          tuition: '$৪,৫০০ – $৮,৮০০ / বছর',
          fieldKey: 'Business & MBA',
        },
        {
          title: 'ইলেকট্রিক্যাল, সিভিল ও মেকানিক্যাল ইঞ্জিনিয়ারিং',
          unis: 'Monash Malaysia · UTM · UCSI',
          duration: '৪ বছর (BEng Hons)',
          tuition: '$৩,৮০০ – $১১,৫০০ / বছর',
          fieldKey: 'Engineering',
        },
        {
          title: 'হসপিটালিটি, ট্যুরিজম ও কালিনারি আর্টস',
          unis: 'Taylor’s (QS #১৭) · MSU',
          duration: '৩ বছর + পেইড ইন্ডাস্ট্রি ইন্টার্নশিপ',
          tuition: '$৪,৫০০ – $৮,৫০০ / বছর',
          fieldKey: 'Hospitality & Tourism',
        },
      ],
      ctaLabel: 'যোগ্যতা যাচাই করুন',
    },
    process: {
      kicker: 'কেন মালয়েশিয়া এবং আমাদের প্রক্রিয়া',
      title: 'বাংলাদেশ থেকে কুয়ালালামপুর যাত্রার ৪টি সহজ ধাপ',
      subtitle: 'কোনো গোপন চার্জ ছাড়া স্বচ্ছ কাউন্সেলিং—ফাইল মূল্যায়ন থেকে শুরু করে কুয়ালালামপুর এয়ারপোর্ট পিকআপ পর্যন্ত।',
      whyTitle: 'কেন বাংলাদেশি শিক্ষার্থীরা মালয়েশিয়া বেছে নিচ্ছেন',
      whyPoints: [
        {
          title: '৬০% পর্যন্ত কম খরচ',
          desc: 'বার্ষিক টিউশন ফি $৩,৫০০ থেকে শুরু এবং কুয়ালালামপুরে মাসিক থাকা-খাওয়ার খরচ ~$৩২০ ডলারের মধ্যে।',
        },
        {
          title: 'UK ও অস্ট্রেলিয়ান ডুয়াল ডিগ্রি',
          desc: 'মালয়েশিয়ায় থেকেই মোনাশ অস্ট্রেলিয়া, ল্যাঙ্কাস্টার UK বা ডি মন্টফোর্ট বিশ্ববিদ্যালয়ের ডিগ্রি অর্জন করুন।',
        },
        {
          title: 'দ্রুত ডিজিটাল EMGS ভিসা',
          desc: 'দীর্ঘ দূতাবাস ইন্টারভিউ ছাড়া ৪–৬ সপ্তাহের মধ্যে দ্রুত অনলাইন eVAL ভিসা অনুমোদন।',
        },
        {
          title: 'হালাল ও নিরাপদ পরিবেশ',
          desc: 'ঢাকা থেকে মাত্র ৩.৫ ঘণ্টার সরাসরি ফ্লাইটে নিরাপদ ও মুসলিম-বান্ধব পরিবেশ।',
        },
      ],
      stepsTitle: '৪ ধাপের ভর্তি সময়রেখা',
      steps: [
        {
          num: '০১',
          title: 'বিনামূল্যে যোগ্যতা ও স্কলারশিপ ম্যাচিং',
          desc: 'খুলনা অফিসে অথবা হোয়াটসঅ্যাপে আপনার SSC/HSC জিপিএ ও বাজেট অনুযায়ী সেরা বিশ্ববিদ্যালয় নির্বাচন করুন।',
        },
        {
          num: '০২',
          title: 'অফার লেটার (LOE) সংগ্রহ',
          desc: 'কাগজপত্র যাচাইয়ের পর সরাসরি বিশ্ববিদ্যালয়ে আবেদন করে ৩–৭ কর্মদিবসে অফার লেটার নিশ্চিত করা হয়।',
        },
        {
          num: '০৩',
          title: 'EMGS ভিসা ও SEV প্রসেসিং',
          desc: 'মেডিকেল স্ক্রিনিং ও EMGS eVAL অনুমোদনের পর ঢাকা থেকে সিঙ্গেল এন্ট্রি ভিসা (SEV) সম্পন্ন হয়।',
        },
        {
          num: '০৪',
          title: 'ফ্লাইট বুকিং ও মালয়েশিয়া যাত্রা',
          desc: 'প্রি-ডিপারচার ব্রিফিং, ছাত্রাবাস নিশ্চিতকরণ এবং কুয়ালালামপুর এয়ারপোর্ট (KLIA) রিসিপশন।',
        },
      ],
    },
    checklist: {
      kicker: 'আবেদন প্রস্তুতি',
      title: 'মালয়েশিয়া ভর্তির প্রয়োজনীয় ডকুমেন্ট চেকলিস্ট',
      subtitle: 'খুলনা অফিসে আসার আগে বা অনলাইন আবেদন শুরু করার আগে আপনার প্রস্তুত কাগজপত্রগুলোতে টিক দিন।',
      progressLabel: 'প্রস্তুত ডকুমেন্ট',
      officeBannerTitle: 'খুলনা অফিসে আনুন অথবা হোয়াটসঅ্যাপে PDF স্ক্যান পাঠান',
      officeBannerDesc: 'EMGS-এ জমা দেওয়ার আগে আমাদের কাউন্সেলর প্রতিটি ডকুমেন্ট যাচাই করেন যাতে ভিসা প্রক্রিয়ায় দেরি না হয়।',
      items: [
        {
          id: 'passport',
          title: 'বৈধ মেশিন-রিডেবল / ই-পাসপোর্ট',
          requiredFor: 'সকল আবেদনকারী · ন্যূনতম ১৮ মাস মেয়াদ',
          note: 'তথ্যপৃষ্ঠা এবং পূর্বের সকল ভিসা/সিল থাকা পৃষ্ঠার পরিষ্কার রঙিন স্ক্যান।',
        },
        {
          id: 'transcripts',
          title: 'SSC ও HSC মার্কশিট এবং মূল সার্টিফিকেট',
          requiredFor: 'ফাউন্ডেশন / ডিপ্লোমা / ব্যাচেলর (মাস্টার্সের জন্য অনার্স সনদসহ)',
          note: 'মূল মার্কশিট ও বোর্ড সার্টিফিকেট; অফার লেটারের পর সত্যায়নের নির্দেশনা দেওয়া হবে।',
        },
        {
          id: 'english',
          title: 'IELTS স্কোর বা MOI সার্টিফিকেট',
          requiredFor: 'ইংরেজি দক্ষতার প্রমাণ',
          note: 'APU, UCSI, MSU এবং UTM-এর নির্দিষ্ট প্রোগ্রামে MOI সার্টিফিকেট গ্রহণযোগ্য।',
        },
        {
          id: 'photo',
          title: 'পাসপোর্ট সাইজ স্টুডিও ছবি',
          requiredFor: 'EMGS eVAL ও বিশ্ববিদ্যালয় পোর্টাল',
          note: 'সাদা ব্যাকগ্রাউন্ড (৩৫মিমি x ৫০মিমি) EMGS নির্দেশিকা অনুযায়ী ডিজিটাল কপি।',
        },
        {
          id: 'medical',
          title: 'EMGS হেলথ ডিক্লারেশন ও প্রি-অ্যারাইভাল মেডিকেল',
          requiredFor: 'ভিসা সাবমিশন ধাপ',
          note: 'অফার লেটার পাওয়ার পর বাংলাদেশে EMGS-অনুমোদিত মেডিকেল সেন্টারে সম্পন্ন করতে হয়।',
        },
      ],
    },
    visaAndStories: {
      visaKicker: 'EMGS ও ভর্তি গাইড',
      visaTitle: 'মালয়েশিয়া ভিসা ও স্কলারশিপ নির্দেশিকা',
      visaCards: [
        {
          category: 'EMGS ভিসা গাইড',
          title: 'ধাপে ধাপে EMGS eVAL ও সিঙ্গেল এন্ট্রি ভিসা (SEV) সময়সূচী',
          readTime: '৪ মিনিট পাঠ',
          summary: '৩৫% থেকে ৮০% eVAL ট্র্যাকারের ধাপ, মেডিকেল ক্লিয়ারেন্স এবং VFS-এ SEV জমা দেওয়ার নিয়ম জানুন।',
        },
        {
          category: 'MOI বনাম IELTS',
          title: 'IELTS ছাড়া কীভাবে MOI দিয়ে মালয়েশিয়ার বিশ্ববিদ্যালয়ে আবেদন করবেন',
          readTime: '৩ মিনিট পাঠ',
          summary: 'কোন কোন বিশ্ববিদ্যালয়ে মিডিয়াম অব ইন্সট্রাকশন (MOI) বা অভ্যন্তরীণ প্লেসমেন্ট টেস্ট গ্রহণ করা হয়।',
        },
        {
          category: 'খরচের হিসাব',
          title: 'কুয়ালালামপুর ও শাহ আলমে মাসিক জীবনযাত্রার বাস্তবসম্মত বাজেট',
          readTime: '৫ মিনিট পাঠ',
          summary: 'ছাত্রাবাস ভাড়া, ক্যাম্পাস শাটল, হালাল খাবার এবং সেমিস্টার ব্রেকে খণ্ডকালীন কাজের নিয়ম।',
        },
      ],
      storiesKicker: 'সফলতার গল্প',
      storiesTitle: '4U Education-এর মাধ্যমে মালয়েশিয়ায় পাড়ি জমানো শিক্ষার্থী',
      stories: [
        {
          name: 'তানভীর আহমেদ',
          origin: 'খুলনা · BSc Computer Science (AI), APU',
          outcome: 'HSC GPA ৪.৮৩ · ২৫% স্কলারশিপ · Fly to MY সম্পন্ন',
          quote: 'খুলনা অফিসে মার্কশিট নিয়ে যাওয়ার ৫ দিনের মধ্যেই APU-এর অফার লেটার পেয়েছি। কোনো জটিলতা ছাড়াই EMGS eVAL ও SEV ভিসা হাতে পাই।',
        },
        {
          name: 'সাদিয়া আফরিন',
          origin: 'ঢাকা · MBA Digital Leadership, Taylor’s',
          outcome: 'CGPA ৩.৪৫ · অনলাইন হোয়াটসঅ্যাপ কাউন্সেলিং · SEV অনুমোদিত',
          quote: 'ফাইল সাবমিশন থেকে শুরু করে অফার লেটার ও ভিসা ট্র্যাকিং পর্যন্ত প্রতিটি ধাপ হোয়াটসঅ্যাপে স্পষ্টভাবে জানানো হয়েছে।',
        },
      ],
    },
    faq: {
      kicker: 'সচরাচর জিজ্ঞাসা',
      title: 'প্রায়ই জিজ্ঞাসিত প্রশ্নোত্তর',
      items: [
        {
          q: 'বাংলাদেশের HSC GPA (৫.০ স্কেল) দিয়ে কি মালয়েশিয়ার বিশ্ববিদ্যালয়ে আবেদন করা যায়?',
          a: 'হ্যাঁ, মালয়েশিয়ার সকল পার্টনার বিশ্ববিদ্যালয় বাংলাদেশের SSC ও HSC ফলাফল গ্রহণ করে। সাধারণত ৩.৩+ GPA থাকলে ফাউন্ডেশন/ডিপ্লোমা এবং ৩.৫–৪.৪+ GPA থাকলে সরাসরি ব্যাচেলর প্রোগ্রামে আবেদন করা যায়।',
        },
        {
          q: 'আপনাদের কি খুলনা অফিসে সরাসরি এবং অনলাইনে উভয়ভাবে কাউন্সেলিং সুবিধা আছে?',
          a: 'হ্যাঁ! খুলনার শিক্ষার্থীরা সরাসরি আমাদের খুলনা অফিসে এসে পরামর্শ নিতে পারেন, এবং বাংলাদেশের যেকোনো প্রান্ত থেকে অনলাইন হোয়াটসঅ্যাপ কাউন্সেলিংয়ের মাধ্যমে সম্পূর্ণ আবেদন ও ভিসা প্রক্রিয়া সম্পন্ন করা যায়।',
        },
        {
          q: 'IELTS ছাড়া কি আবেদন করা সম্ভব?',
          a: 'হ্যাঁ, APU, UCSI, MSU এবং UTM-সহ বেশ কিছু বিশ্ববিদ্যালয়ে MOI সার্টিফিকেট অথবা অনলাইন/ক্যাম্পাস ইংলিশ প্লেসমেন্ট টেস্টের মাধ্যমে ভর্তি হওয়া যায়।',
        },
        {
          q: 'মালয়েশিয়ায় পড়াশোনার জন্য বার্ষিক কত ডলার বাজেট প্রয়োজন?',
          a: 'UTM-এর মতো পাবলিক বিশ্ববিদ্যালয়ে বার্ষিক টিউশন ফি $৩,৫০০–$৫,০০০ USD থেকে শুরু হয় এবং MSU, UCSI ও APU-তে স্কলারশিপের আগে $৪,২০০–$৭,২০০ USD-এর মধ্যে থাকে।',
        },
      ],
    },
    backendBanner: {
      kicker: '4U Education টিম ও ডেভেলপারদের জন্য',
      title: '৭-ধাপের অ্যাডমিশন পাইপলাইন টেস্ট ও Supabase / Firebase সংযোগ গাইড',
      desc: 'ফর্ম ও এআই চ্যাট থেকে আসা লাইভ লিড দেখুন, ৭টি lead_stage এবং ৪টি lead_status ধাপে পরিবর্তন পরীক্ষা করুন এবং রেডি SQL, Firestore Rules ও Google Sheets কোড কপি করুন।',
      openPipelineBtn: 'পাইপলাইন ট্র্যাকার খুলুন',
      openGuideBtn: 'Supabase ও Firebase গাইড দেখুন',
    },
    footer: {
      tagline: 'মালয়েশিয়ার শীর্ষ বিশ্ববিদ্যালয়ে আপনার ভর্তির বিশ্বস্ত মাধ্যম · অফিসিয়াল স্টুডেন্ট প্লেসমেন্ট ও EMGS সাপোর্ট',
      khulnaAddress: 'খুলনা কাউন্সেলিং অফিস · সরাসরি ও অনলাইন সাপোর্ট সমগ্র বাংলাদেশে',
      dhakaSupport: 'কুয়ালালামপুর এয়ারপোর্ট রিসিপশন ও আবাসন সহায়তা',
      whatsappDirect: 'হোয়াটসঅ্যাপে চ্যাট করুন',
      backendLink: 'ব্যাকএন্ড ও API সংযোগ গাইড',
      copyright: '© ২০২৬ 4U Education। সর্বস্বত্ব সংরক্ষিত।',
    },
    chat: {
      title: '4U AI ভর্তি সহায়ক',
      subtitle: 'মালয়েশিয়া বিশ্ববিদ্যালয় · বাংলা ও English',
      welcome:
        'আসসালামু আলাইকুম! আপনার SSC/HSC জিপিএ (বা CGPA), বার্ষিক টিউশন বাজেট (USD) এবং পছন্দের বিষয় লিখুন—আমি এখনই আপনার জন্য সেরা মালয়েশিয়ান বিশ্ববিদ্যালয় ও যোগ্যতা জানিয়ে দিচ্ছি।',
      placeholder: 'যেমন: HSC GPA 4.5, বাজেট ৬,০০০ ডলার, CS পড়তে চাই...',
      send: 'পাঠান',
      starter1: 'HSC GPA 4.5, budget $6,000 USD, want CS in Malaysia',
      starter2: 'এইচএসসি জিপিএ ৪.৪, বাজেট ৫,৫০০ ডলার, আইইএলটিএস ছাড়া আবেদন করা যাবে?',
      syncedNotice: 'আপনার প্রোফাইল New Application পাইপলাইনে সেভ হয়েছে',
      slotsLabel: 'সংগৃহীত তথ্য',
    },
  },
};
