# CS15: Route 53 - DNS & Routing
### AWS SAA-C03 Cheat Sheet

---

## DNS Fundamentals

### Key Concepts
- **DNS**: Translates domain names (example.com) → IP addresses (93.184.216.34)
- **Route 53**: AWS managed DNS service (name = port 53 for DNS)
- **100% SLA** — the only AWS service with this guarantee
- Also a **Domain Registrar** (buy domain names)

### How Route 53 Routes a Request (official AWS diagram)

![How Amazon Route 53 routes traffic for your domain](site/assets/img/route53-how-it-routes-traffic.png)

*Source: [How Amazon Route 53 routes traffic for your domain](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/welcome-dns-service.html)*

```
1  User types www.example.com
2  → DNS resolver (ISP or corporate network)
3  → Root name server:    "ask .com"
4  → .com TLD server:     "ask these 4 Route 53 name servers"  (cached ~2 days)
5  → Route 53 name server
6  ← Route 53 reads the record in the hosted zone: 192.0.2.44
7  ← Resolver returns the IP to the browser and caches it for the TTL
8  → Browser connects straight to 192.0.2.44 (EC2, ALB, S3 website…)
9  ← Web server returns the page
```
- Route 53 only answers step 6. The content never passes through Route 53.
- Resolvers cache answers for the **TTL**, so DNS failover is never instant. Lower the TTL before planned changes.
- Every hosted zone gets **4 name servers** (NS record). Domain registered elsewhere → copy these 4 NS values into that registrar.

> **CORE CONCEPT: what's actually stored for this diagram**
>
> One public hosted zone `example.com`, holding **3 records**:
>
> | Record name | Type | Value | Created by |
> |-------------|------|-------|------------|
> | `example.com` | **NS** | 4 name servers (one each under .com, .net, .org, .co.uk) | Route 53, automatically |
> | `example.com` | **SOA** | Zone admin details and timers | Route 53, automatically |
> | `www.example.com` | **A** | `192.0.2.44` (the answer in step 6) | **You** |
>
> - The diagram draws **one** Route 53 name server to keep it simple. The page text says the .com server returns **four**. Route 53 hosts every zone on 4 servers in 4 TLDs; the resolver picks any one.
> - All four sit in **one NS record**: a record can hold several values.
> - Steps 3–4 work because the registrar publishes those 4 names in the .com TLD (**delegation**). Route 53 does this if it's your registrar; otherwise you copy the 4 NS values yourself.
> - Real names look like `ns-2048.awsdns-64.com` (AWS's example). Your zone gets its own four.
>
> | Common mix-up | Actually |
> |---------------|----------|
> | 4 name servers = 4 records | 3 records; the NS record holds 4 values |
> | The zone lives on one server | It lives on 4 servers in 4 TLDs |
> | A new hosted zone is empty | NS and SOA exist from the start |

### What's Inside a Record
| Part | Meaning |
|------|---------|
| **Name** | Domain or subdomain; must end with the zone name (`www.example.com` in `example.com`, never `www.example.ca`) |
| **Type** | A, AAAA, CNAME, MX… decides what the value looks like |
| **Value** | The answer (an IP, a hostname, mail servers…) |
| **TTL** | Seconds resolvers may cache the answer |
| **Routing policy** | How Route 53 chooses when one name has several records |

- Records are **free**; you pay per hosted zone and per query (alias queries to AWS resources are free).
- New hosted zones come with **NS** and **SOA** records already created.

### DNS Record Types
| Record | Maps | Example |
|--------|------|---------|
| **A** | Domain → IPv4 | example.com → 1.2.3.4 |
| **AAAA** | Domain → IPv6 | example.com → 2001:db8::1 |
| **CNAME** | Domain → another domain | db.example.com → mydb.abc123.us-east-1.rds.amazonaws.com |
| **Alias** | Domain → AWS resource (Route 53 only) | example.com → d1234.cloudfront.net |
| **NS** | Nameservers for zone | example.com → ns-1.awsdns.com |
| **MX** | Mail servers + priority | example.com → 10 mail.example.com |
| **TXT** | Text data (verification, SPF/DKIM) | example.com → "v=spf1..." |
| **SOA** | Zone authority info | Created automatically |
| **CAA** | Which CAs may issue certificates | example.com → 0 issue "amazon.com" (allows ACM) |
| **PTR** | IP → name (reverse lookup) | Name-level only |
| **SRV** | Service host + port | Name-level only |

> **Hook**: **A** = Address (IPv4). **AAAA** = four times longer (IPv6). **C**NAME = **C**opy-of another name. **M**X = **M**ail. **N**S = **N**ame servers. **CAA** = **C**ontrols **A**uthorities.

### CNAME vs Alias

| Feature | CNAME | Alias |
|---------|-------|-------|
| Zone apex (naked domain) | ❌ Cannot use | ✅ Can use |
| Cost | Charged per query (double if it points at another Route 53 record) | **Free** for AWS resources |
| Target | Any hostname | Selected AWS resources, or another record in the same zone |
| TTL | You set it | Can't set it; uses the target's TTL |
| Example | db.example.com → RDS endpoint | example.com → ALB |
| Health | Needs its own health check | "Evaluate target health" |

> **Key Rule**: Use **Alias** for AWS resources (it's free and works at zone apex). Use CNAME only for non-AWS targets.
> **Why no CNAME at the apex?** A CNAME can't share its name with any other record, and the apex already has NS and SOA records.

### Alias Targets (What Alias Can Point To)
- ELB (ALB, NLB, CLB), CloudFront, API Gateway, S3 bucket configured as a website, VPC interface endpoint
- Global Accelerator, Elastic Beanstalk, App Runner, AppSync, OpenSearch Service
- Another Route 53 record of the same type in the same hosted zone
- **Cannot** alias to an EC2 instance's DNS name or an RDS endpoint → use an A record (Elastic IP) or a CNAME on a subdomain

---

## Hosted Zones

| Type | Description | Cost |
|------|-------------|------|
| **Public Hosted Zone** | Routes internet traffic to resources | $0.50/month per zone |
| **Private Hosted Zone** | Routes traffic within VPC(s) | $0.50/month per zone |

---

## Routing Policies

### Simple Routing
- Map domain to one or more IP addresses
- If multiple values: Client receives ALL, chooses randomly (client-side LB)
- **No health checks** on individual records
- Use Case: Single resource, no special routing needs

### Weighted Routing
- Route X% of traffic to each resource
- Weights don't need to add to 100 (it's proportional)
- **Health checks**: Yes — unhealthy targets removed
- Weight = 0 → no traffic; All weights = 0 → equal distribution
- Use Case: A/B testing, gradual deployments, load distribution

```
Record A (Weight 70) → Production server (70% traffic)
Record B (Weight 20) → New version (20% traffic)
Record C (Weight 10) → Canary (10% traffic)
```

### Latency-Based Routing
- Route to the region with **lowest latency** for the user
- Latency measured from user to AWS region
- **Health checks**: Yes
- Use Case: Global applications where speed matters

### Failover Routing
- **Active-Passive** setup
- Primary: Must have health check
- Secondary: Used when primary is unhealthy
- Use Case: Active-passive disaster recovery

```
DNS Query → Health Check on Primary
              ├── Healthy → Return Primary IP
              └── Unhealthy → Return Secondary IP
```

### Geolocation Routing
- Route based on **user's geographic location** (continent, country, state)
- Must set a **default** record (for non-matching locations)
- **Health checks**: Yes
- Use Case: Content localization, restrict distribution, compliance

> **Difference from Latency**: Geolocation = WHERE user is physically. Latency = which region responds fastest. A US user always gets US routing even if a EU server is faster.

### Geoproximity Routing
- Route based on geographic location of users AND resources
- Uses **bias** to expand or shrink routing region
- Positive bias (+) = attract more traffic
- Negative bias (-) = send traffic away
- Can be created as normal records (Traffic Flow is no longer required)
- Use Case: Shift traffic between regions without moving resources

### Multi-Value Routing
- Return up to **8 healthy records** to client
- Client chooses one (client-side load balancing)
- **Health checks**: Yes (only healthy records returned)
- Use Case: Simple load balancing without ELB
- NOT a substitute for ELB (but better than Simple routing)

### IP-Based Routing
- Route based on **client's IP address** (CIDR blocks)
- Define CIDR-to-endpoint mappings
- Use Case: Route specific ISPs/offices to specific endpoints, optimize costs

### AZ-Affinity Routing (name only)
- Newer than SAA-C03: keeps traffic in the caller's Availability Zone, with fallback to the Region

---

## Health Checks

### Types
| Type | Monitors |
|------|----------|
| **Endpoint** | Monitor an IP or domain (HTTP, HTTPS, TCP) |
| **Calculated** | Combine multiple health checks (AND, OR, NOT) |
| **CloudWatch Alarm** | Monitor CloudWatch metric state |

### Endpoint Health Check
- 15 global health checkers evaluate your endpoint
- Healthy if **≥ 18%** of checkers report healthy
- Interval: 30 sec (default) or 10 sec ($$)
- Supports: HTTP, HTTPS, TCP
- HTTP/HTTPS: Can check response body (first 5120 bytes) for string match
- **Must allow Route 53 health checker IPs** in security groups/firewall

### Key Points
- Health checks are PUBLIC — they access your endpoints from the internet
- For **private resources**: Use CloudWatch Alarm + Calculated Health Check
- Unhealthy endpoint → Route 53 stops returning it
- Health check + Failover routing = Automatic DR

> **Exam Tips**:
> - "Route traffic to closest region" = Latency-based
> - "A/B testing with traffic split" = Weighted
> - "Different content per country" = Geolocation
> - "Automatic failover to DR site" = Failover + Health Check
> - "Cannot use CNAME for naked domain" → Use Alias record
> - "Free DNS queries" → Use Alias (to AWS resources)

---

## Route 53 + Architecture Patterns

### Blue-Green Deployment
```
DNS: app.example.com
  ├── Weighted 100% → Blue (current production)
  └── Weighted 0%   → Green (new version)
  
Cutover: Shift weight from Blue to Green gradually
```

### Active-Passive Failover
```
DNS: app.example.com (Failover policy)
  ├── Primary → ALB in us-east-1 (Health Check ✅)
  └── Secondary → ALB in eu-west-1 (used when primary fails)
```

### Active-Active Multi-Region
```
DNS: app.example.com (Latency policy)
  ├── us-east-1 → ALB (Health Check ✅)
  ├── eu-west-1 → ALB (Health Check ✅)
  └── ap-southeast-1 → ALB (Health Check ✅)
Users routed to lowest-latency region automatically
```

---

## Domain Registration
- Route 53 is also a domain registrar
- Can transfer domains TO Route 53
- Can use Route 53 DNS without buying domain from AWS (change NS records at registrar)
- Domain registration ≠ DNS hosting (they're separate)
